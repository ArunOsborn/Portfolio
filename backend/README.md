# README

## Cookage Database

The NestJS API uses TypeORM with a SQLite database. By default, it uses
`../../cookage.sqlite`, relative to the backend project directory. This resolves
consistently whether the application is run from TypeScript or compiled output.

SQLite does not require a particular extension. Common choices are `.sqlite`,
`.sqlite3`, and `.db`; lowercase names are conventional. `cookage.sqlite` is
therefore a suitable name.

- `DATABASE_PATH`: override the database file path.
- `TYPEORM_SYNCHRONIZE=false`: disable automatic schema synchronization.

Automatic synchronization is convenient during development. Use migrations and
disable synchronization for a production deployment.

All quantities can be converted to SI units. Mass is stored in kilograms and
energy is stored in joules (4184 J = 1 kCal).

### Recipe
- id
- name
- description
- story (optional)
- authorName
- isCommunityAdded
- linkToOriginalWebsite (optional)
- ratingHalfStarsTotal: running sum of all ratings in half stars, kept in sync
  with `Recipe Rating` so the mean never needs a table scan
- ratingCount: number of ratings
- createdAt
- updatedAt

### Recipe Step
TODO: Add step groups where parts need to be done together and don't affect other steps.
- id
- order
- instruction
- recipeId

### Ingredient
More nutritional information should be added in the future as well as the concept of substitute ingredients.
- id
- name
- energyPerKg

### Ingredient Aliases
- id
- alias_name
- ingredientId

### Quantity Unit
- id
- name
- kilogramsPerUnit

### Step Ingredient
- id
- stepId
- ingredientId
- quantity
- unitOfQuantityId

### Action
- id
- name

### Equipment
- id
- name

Actions and equipment use a generated many-to-many join table. Recipe steps and
actions also use a generated many-to-many join table.

### Recipe Images
Uploaded images are converted to JPEG XL (medium quality, 8-bit, at most 2160px
tall, never enlarged) before being stored.
- id
- name
- mimeType
- data: the image bytes (blob, not selected by default)
- userId (optional): the uploader, links to `User`; set to null if the user is deleted
- recipeId

### User
Identified for now by a placeholder `X-User-Id` header that is trusted as-is; the
user row is created on first use.
- id
- username (unique)
- displayName
- email (optional, unique)

### Recipe Rating
One row per user per recipe (composite primary key `userId` + `recipeId`).
Indexed by `recipeId`.
- userId
- recipeId
- halfStars: 1-10, i.e. 0.5 to 5 stars
- createdAt
- updatedAt

## Recipe API

The recipes endpoints are:

- `POST /recipes`: create a recipe and optional nested steps, ingredients,
  actions, and equipment.
- `GET /recipes`: list recipes.
- `GET /recipes/search?q=`: search by name, story, action, ingredient and
  ingredient alias. With no query, returns 10 random recipes. Each result
  includes `firstImageId`.
- `GET /recipes/lookups`: existing actions, ingredients and units.
- `GET /recipes/:id`: get one fully populated recipe.
- `PATCH /recipes/:id`: update recipe fields; supplied `steps` replace the
  existing collection.
- `DELETE /recipes/:id`: delete a recipe and its child records.
- `POST /recipes/:id/images`: upload an image (multipart field `file`, max
  10MB, requires `X-User-Id`).
- `GET /recipes/:id/images/:imageId`: download an image.
- `DELETE /recipes/:id/images/:imageId`: remove an image (owner only).
- `GET /recipes/:id/rating`: `{ average, count, mine }`; `mine` needs `X-User-Id`.
- `PUT /recipes/:id/rating`: body `{ "stars": 0.5-5 }` in steps of 0.5
  (requires `X-User-Id`).

Requests are rate limited per IP (120 per minute by default, 20 for ratings,
10 for image uploads).

Example create payload:

```json
{
  "name": "Vegetable soup",
  "description": "A simple soup",
  "story": "Optional background",
  "authorName": "Example",
  "isCommunityAdded": true,
  "steps": [
    {
      "order": 1,
      "instruction": "Simmer until tender",
      "ingredients": [
        {
          "name": "carrot",
          "aliases": ["carrots"],
          "energyPerKg": 1720000,
          "quantity": 2,
          "unit": {
            "name": "piece",
            "kilogramsPerUnit": 0.08
          }
        }
      ],
      "actions": [
        {
          "name": "simmer",
          "equipment": ["stockpot"]
        }
      ]
    }
  ]
}
```