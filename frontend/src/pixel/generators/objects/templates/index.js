// Registry of every object template across all categories.
import { NATURE_TEMPLATES } from "./nature.js";
import { BUILDING_TEMPLATES } from "./buildings.js";
import { FURNITURE_TEMPLATES } from "./furniture.js";
import { FANTASY_TEMPLATES } from "./fantasy.js";
import { LIFESTYLE_TEMPLATES } from "./lifestyle.js";
import { TECHNOLOGY_TEMPLATES } from "./technology.js";
import { CUSTOM_TEMPLATES } from "./custom.js";
import { EXTRA_TEMPLATES } from "./extras.js";
import { OBJECT_CATEGORIES, objectSchema } from "./common.js";

export { OBJECT_CATEGORIES } from "./common.js";

export const OBJECT_TEMPLATES = [
  ...NATURE_TEMPLATES,
  ...BUILDING_TEMPLATES,
  ...FURNITURE_TEMPLATES,
  ...FANTASY_TEMPLATES,
  ...LIFESTYLE_TEMPLATES,
  ...TECHNOLOGY_TEMPLATES,
  ...EXTRA_TEMPLATES,
  ...CUSTOM_TEMPLATES,
];

export const OBJECT_TEMPLATE_BY_ID = Object.fromEntries(
  OBJECT_TEMPLATES.map((template) => [template.id, template]),
);

export function objectTemplate(id) {
  const template = OBJECT_TEMPLATE_BY_ID[id];
  if (!template) throw new Error(`Unknown object template: ${id}`);
  return template;
}

export function objectSchemaFor(id) {
  return objectSchema(objectTemplate(id));
}

export function objectTemplatesByCategory() {
  return OBJECT_CATEGORIES.map((category) => ({
    ...category,
    templates: OBJECT_TEMPLATES.filter(
      (template) => template.category === category.id,
    ),
  })).filter((category) => category.templates.length);
}