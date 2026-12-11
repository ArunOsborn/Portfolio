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
- authorName
- isCommunityAdded
- linkToOriginalWebsite (optional)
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
- id
- name
- recipeId

## Recipe API

The recipes endpoints are:

- `POST /recipes`: create a recipe and optional nested steps, images, ingredients,
  actions, and equipment.
- `GET /recipes`: list recipes.
- `GET /recipes/:id`: get one fully populated recipe.
- `PATCH /recipes/:id`: update recipe fields; supplied `steps` or `images`
  replace the existing collection.
- `DELETE /recipes/:id`: delete a recipe and its child records.

Example create payload:

```json
{
  "name": "Vegetable soup",
  "description": "A simple soup",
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
  ],
  "images": [{ "name": "vegetable-soup.jpg" }]
}
```