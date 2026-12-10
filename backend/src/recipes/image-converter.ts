import {
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

const MAX_HEIGHT = 2160;

export const JXL_MIME_TYPE = 'image/jxl';

let initialised: Promise<void> | undefined;

// The package's default loader uses fetch(), which cannot read local files in
// Node, so the WASM module is compiled from disk and passed in explicitly.
function initEncoder(): Promise<void> {
  initialised ??= (async () => {
    const { init } = await import('@jsquash/jxl/encode.js');
    const wasm = await readFile(
      require.resolve('@jsquash/jxl/codec/enc/jxl_enc.wasm'),
    );
    await init(await WebAssembly.compile(wasm));
  })();
  return initialised;
}

// Decodes any supported image, downsizes it to at most 2160px tall (never
// enlarging), and re-encodes it as 8-bit JPEG XL at the encoder's medium
// settings (quality 75, effort 7).
export async function convertToJxl(input: Buffer): Promise<Buffer> {
  let raw: { data: Buffer; info: sharp.OutputInfo };
  try {
    raw = await sharp(input)
      .rotate()
      .resize({ height: MAX_HEIGHT, withoutEnlargement: true })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw new BadRequestException('The uploaded file is not a valid image');
  }

  await initEncoder();
  const { default: encode } = await import('@jsquash/jxl/encode.js');
  try {
    const encoded = await encode(
      {
        data: new Uint8ClampedArray(raw.data),
        width: raw.info.width,
        height: raw.info.height,
      } as ImageData,
      { quality: 75, effort: 7 },
    );
    return Buffer.from(encoded);
  } catch {
    // An aborted WASM instance is unusable, so start fresh on the next upload
    initialised = undefined;
    throw new UnprocessableEntityException('The image could not be encoded');
  }
}
