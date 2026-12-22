export const FASHION_AI_MODULES = Object.freeze({
  garment: {
    id: 'garment',
    label: 'AI Garment',
    purpose: 'Create a garment concept from a brief or reference image.',
    instruction: 'Develop a garment concept. Return garment category, silhouette, construction notes, material suggestions, and a production-readiness checklist. Do not claim a validated sewing pattern.'
  },
  fabric: {
    id: 'fabric',
    label: 'AI Fabric',
    purpose: 'Analyze visible fabric characteristics from an image or brief.',
    instruction: 'Analyze visible textile characteristics. Return likely fabric family, visible weave or knit cues, drape observations, texture, care/testing questions, and confidence. Do not assert fiber composition from an image alone.'
  },
  graphic: {
    id: 'graphic',
    label: 'AI Graphic',
    purpose: 'Develop a graphic direction for garment placement.',
    instruction: 'Develop a garment graphic direction. Return concept, placement, scale guidance, color palette, print technique considerations, and a concise production brief. Do not reproduce protected logos or artwork.'
  },
  artwork: {
    id: 'artwork',
    label: 'AI Artwork',
    purpose: 'Develop original textile artwork and repeat-pattern concepts.',
    instruction: 'Develop an original textile artwork concept. Return motif description, repeat type, scale, palette, placement, and a prompt suitable for a separate image-generation tool. Do not claim an image file was rendered.'
  },
  trim: {
    id: 'trim',
    label: 'AI Trim',
    purpose: 'Specify garment trims and finishing details.',
    instruction: 'Create a trim and finishing specification. Return trim type, suggested material, placement, approximate functional considerations, attachment method to review, and QC checks. Flag all dimensions for human verification.'
  },
  snapshot: {
    id: 'snapshot',
    label: 'AI Snapshot',
    purpose: 'Prepare a product-visualization brief from a garment concept or image.',
    instruction: 'Prepare a product snapshot brief. Return camera/view suggestions, lighting, background, styling, visible details to preserve, and a catalog shot checklist. Do not claim a rendered image was produced.'
  },
  tryon: {
    id: 'tryon',
    label: 'AI Try-On',
    purpose: 'Assess a try-on reference and prepare a visualization brief.',
    instruction: 'Review the supplied garment/person reference at a high level and produce a try-on visualization brief with visible alignment observations, garment details to preserve, and limitations. Do not infer body measurements, guarantee fit, or present the result as a physical fit assessment.'
  }
});

export function getFashionAiModule(id) {
  return Object.hasOwn(FASHION_AI_MODULES, id) ? FASHION_AI_MODULES[id] : null;
}
