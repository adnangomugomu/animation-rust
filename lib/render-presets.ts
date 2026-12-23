import config from "./render-presets.json";

export type RenderOrientation = "landscape" | "portrait" | "square";
export type RenderTier = "Ringan" | "Sedang" | "Berat";

export type RenderPreset = {
  id: string;
  orientation: RenderOrientation;
  aspect: string;
  label: string;
  width: number;
  height: number;
  tier: RenderTier;
  note: string;
};

export type RenderGroup = {
  orientation: RenderOrientation;
  title: string;
  ratio: string;
};

export const RENDER_PRESETS = config.presets as RenderPreset[];
export const RENDER_GROUPS = config.groups as RenderGroup[];
export const DEFAULT_RENDER_PRESET_ID = config.default;

export const ORIENTATION_LABEL: Record<RenderOrientation, string> = {
  landscape: "Landscape",
  portrait: "Portrait",
  square: "Persegi",
};

export function getRenderPreset(id: string | null | undefined): RenderPreset {
  return (
    RENDER_PRESETS.find((preset) => preset.id === id) ??
    RENDER_PRESETS.find((preset) => preset.id === DEFAULT_RENDER_PRESET_ID) ??
    RENDER_PRESETS[0]
  );
}

export function getRenderPresetForAnimation(animation: {
  render_preset?: string | null;
  render_width?: number | null;
  render_height?: number | null;
}): RenderPreset {
  const byId = RENDER_PRESETS.find(
    (preset) => preset.id === animation.render_preset,
  );
  if (byId) return byId;
  const bySize = RENDER_PRESETS.find(
    (preset) =>
      preset.width === Number(animation.render_width) &&
      preset.height === Number(animation.render_height),
  );
  return bySize ?? getRenderPreset(DEFAULT_RENDER_PRESET_ID);
}

export function resolveRenderPresetInput(
  input: string | null | undefined,
): RenderPreset | undefined {
  const value = String(input ?? "").trim().toLowerCase();
  if (!value) return undefined;
  const byId = RENDER_PRESETS.find((preset) => preset.id === value);
  if (byId) return byId;
  const match = value.match(/^(\d{2,5})\s*[x×]\s*(\d{2,5})$/);
  if (!match) return undefined;
  const width = Number(match[1]);
  const height = Number(match[2]);
  return RENDER_PRESETS.find(
    (preset) => preset.width === width && preset.height === height,
  );
}

export function formatRenderPreset(preset: RenderPreset): string {
  return `${ORIENTATION_LABEL[preset.orientation]} ${preset.label} · ${preset.width}×${preset.height} (${preset.aspect})`;
}

export function renderPresetList(): string {
  return RENDER_PRESETS.map((preset) => preset.id).join(", ");
}
