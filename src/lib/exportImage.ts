import type { Collection, MediaItem } from "../types";
import { MEDIA_TYPE_CONFIG } from "../types";
import { getEloTier, getTotalMatches } from "./elo";
import { readCoverDataUrl } from "./api/covers";

export type ExportLayout = "top10" | "tierlist";
export const MAX_TIERLIST_ITEMS = 60;

export interface ExportCanvasLabels {
  mediaLabel: string;
  itemsLabel: string;
  matchesLabel: string;
  footerText: string;
}

const TIERS: Array<{ label: "S" | "A" | "B" | "C" | "D" | "F"; color: string }> = [
  { label: "S", color: "#e8a045" },
  { label: "A", color: "#4a9eff" },
  { label: "B", color: "#22c55e" },
  { label: "C", color: "#94a3b8" },
  { label: "D", color: "#f43f5e" },
  { label: "F", color: "#6b7280" },
];

function loadImage(dataUrl: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCoverOrFallback(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  title: string,
  accent: string,
  x: number,
  y: number,
  w: number,
  h: number,
  radius = 8,
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.clip();

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    ctx.drawImage(img, x + (w - drawW) / 2, y + (h - drawH) / 2, drawW, drawH);
  } else {
    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, "#171726");
    grad.addColorStop(1, "#0d0d16");
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    ctx.fillStyle = accent;
    ctx.font = `800 ${Math.round(Math.min(w, h) * 0.38)}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const initials = title
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase() ?? "")
      .join("");
    ctx.fillText(initials || "?", x + w / 2, y + h / 2);
  }

  ctx.restore();
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 1;
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.stroke();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}

async function loadLocalCoverMap(
  items: MediaItem[],
): Promise<Map<string, HTMLImageElement | null>> {
  const entries = await Promise.all(
    items.map(async (item) => {
      const dataUrl = await readCoverDataUrl(item.localImage);
      const image = dataUrl ? await loadImage(dataUrl) : null;
      return [item.id, image] as const;
    }),
  );
  return new Map(entries);
}

export async function renderRankingCanvas(
  collection: Collection,
  sortedItems: MediaItem[],
  layout: ExportLayout,
  labels: ExportCanvasLabels,
): Promise<HTMLCanvasElement> {
  const accent = MEDIA_TYPE_CONFIG[collection.mediaType].color;
  if (layout === "tierlist") {
    return renderTierListCanvas(collection, sortedItems, accent, labels);
  }
  return renderTopTenCanvas(collection, sortedItems, accent, labels);
}

async function renderTopTenCanvas(
  collection: Collection,
  sortedItems: MediaItem[],
  accent: string,
  labels: ExportCanvasLabels,
): Promise<HTMLCanvasElement> {
  const top = sortedItems.slice(0, 10);
  const covers = await loadLocalCoverMap(top);
  const width = 1200;
  const rowsCount = Math.max(0, top.length - 3);
  const height = 560 + rowsCount * 96 + 90;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  // Background
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, "#0b0b13");
  bg.addColorStop(1, "#06060a");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Top accent glow
  const glow = ctx.createRadialGradient(width * 0.5, 0, 10, width * 0.5, 0, 560);
  glow.addColorStop(0, `${accent}28`);
  glow.addColorStop(1, "transparent");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, 420);

  // Header
  ctx.fillStyle = accent;
  ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(`THE RANKING  ·  ${labels.mediaLabel.toUpperCase()}`, 64, 72);

  ctx.fillStyle = "#f0f0f6";
  ctx.font = '800 48px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(truncateText(ctx, collection.name, width - 128), 64, 130);

  ctx.fillStyle = "#7c7c9a";
  ctx.font = '500 20px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(
    `TOP ${top.length}  ·  ${sortedItems.length} ${labels.itemsLabel}  ·  ${new Date().toISOString().slice(0, 10)}`,
    64,
    166,
  );

  // Podium Top 3
  const podium = top.slice(0, 3);
  const cardW = 340;
  const cardH = 320;
  const gap = 26;
  const startX = 64;
  const podiumY = 204;
  const medalColors = ["#e8a045", "#c0c7d1", "#cd7f32"];

  podium.forEach((item, idx) => {
    const x = startX + idx * (cardW + gap);
    const tier = getEloTier(item.elo);

    drawRoundedRect(ctx, x, podiumY, cardW, cardH, 16);
    ctx.fillStyle = "#10101a";
    ctx.fill();
    ctx.strokeStyle = idx === 0 ? `${accent}88` : "rgba(255,255,255,0.1)";
    ctx.lineWidth = idx === 0 ? 2 : 1;
    ctx.stroke();

    drawCoverOrFallback(
      ctx,
      covers.get(item.id) ?? null,
      item.title,
      tier.color,
      x + 18,
      podiumY + 18,
      142,
      212,
      10,
    );

    // Rank badge
    ctx.fillStyle = medalColors[idx];
    ctx.font = '900 32px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(`#${idx + 1}`, x + 178, podiumY + 56);

    // ELO
    ctx.fillStyle = tier.color;
    ctx.font = '800 38px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(String(item.elo), x + 178, podiumY + 114);

    ctx.fillStyle = "#7c7c9a";
    ctx.font = '600 15px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(`TIER ${tier.label}`, x + 178, podiumY + 142);
    ctx.fillText(
      `${item.wins}W-${item.draws}D-${item.losses}L`,
      x + 178,
      podiumY + 174,
    );

    // Title bottom
    ctx.fillStyle = "#f0f0f6";
    ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(truncateText(ctx, item.title, cardW - 36), x + 18, podiumY + 272);

    if (item.metadata.year) {
      ctx.fillStyle = "#7c7c9a";
      ctx.font = '500 15px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(String(item.metadata.year), x + 18, podiumY + 298);
    }
  });

  // Ranks #4 - #10
  const rest = top.slice(3);
  rest.forEach((item, idx) => {
    const rank = idx + 4;
    const y = 556 + idx * 96;
    const tier = getEloTier(item.elo);

    drawRoundedRect(ctx, 64, y, width - 128, 82, 12);
    ctx.fillStyle = "#0e0e17";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = "#7c7c9a";
    ctx.font = '800 24px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = "left";
    ctx.fillText(`#${rank}`, 88, y + 49);

    drawCoverOrFallback(
      ctx,
      covers.get(item.id) ?? null,
      item.title,
      tier.color,
      154,
      y + 11,
      44,
      60,
      6,
    );

    ctx.fillStyle = "#f0f0f6";
    ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(truncateText(ctx, item.title, 680), 218, y + 40);

    ctx.fillStyle = "#7c7c9a";
    ctx.font = '500 15px "JetBrains Mono", ui-monospace, monospace';
    const meta = [
      item.metadata.year ? String(item.metadata.year) : "",
      `${getTotalMatches(item)} ${labels.matchesLabel}`,
    ]
      .filter(Boolean)
      .join(" · ");
    ctx.fillText(meta, 218, y + 64);

    ctx.textAlign = "right";
    ctx.fillStyle = tier.color;
    ctx.font = '800 28px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(String(item.elo), width - 144, y + 50);

    // Tier pill
    drawRoundedRect(ctx, width - 128, y + 24, 42, 34, 6);
    ctx.fillStyle = `${tier.color}22`;
    ctx.fill();
    ctx.strokeStyle = `${tier.color}66`;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = tier.color;
    ctx.font = '800 18px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(tier.label, width - 107, y + 47);
    ctx.textAlign = "left";
  });

  // Footer
  ctx.fillStyle = "#525270";
  ctx.font = '600 15px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(labels.footerText, 64, height - 34);

  return canvas;
}

async function renderTierListCanvas(
  collection: Collection,
  sortedItems: MediaItem[],
  accent: string,
  labels: ExportCanvasLabels,
): Promise<HTMLCanvasElement> {
  const itemsToRender = sortedItems.slice(0, MAX_TIERLIST_ITEMS);
  const covers = await loadLocalCoverMap(itemsToRender);

  const width = 1400;
  const labelW = 112;
  const padX = 56;
  const tileW = 94;
  const tileH = 132;
  const tileGap = 12;
  const rowContentW = width - padX * 2 - labelW - 24;
  const colsPerRow = Math.max(1, Math.floor((rowContentW + tileGap) / (tileW + tileGap)));

  const grouped = TIERS.map((tier) => {
    const tierItems = itemsToRender.filter(
      (item) => getEloTier(item.elo).label === tier.label,
    );
    const lines = Math.max(1, Math.ceil(tierItems.length / colsPerRow));
    const rowHeight = Math.max(156, lines * (tileH + tileGap) + 20);
    return { ...tier, items: tierItems, rowHeight };
  });

  const headerH = 170;
  const footerH = 72;
  const totalRowsH = grouped.reduce((sum, row) => sum + row.rowHeight + 12, 0);
  const height = headerH + totalRowsH + footerH;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#06060a";
  ctx.fillRect(0, 0, width, height);

  // Header
  ctx.fillStyle = accent;
  ctx.font = '700 17px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`THE RANKING TIER LIST  ·  ${labels.mediaLabel.toUpperCase()}`, padX, 62);

  ctx.fillStyle = "#f0f0f6";
  ctx.font = '800 44px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(truncateText(ctx, collection.name, width - padX * 2), padX, 118);

  ctx.fillStyle = "#7c7c9a";
  ctx.font = '500 17px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(
    `${itemsToRender.length} ${labels.itemsLabel}  ·  ${new Date().toISOString().slice(0, 10)}`,
    padX,
    148,
  );

  let cursorY = headerH;
  for (const group of grouped) {
    // Row background
    drawRoundedRect(ctx, padX, cursorY, width - padX * 2, group.rowHeight, 12);
    ctx.fillStyle = "#0d0d16";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Tier label block
    drawRoundedRect(ctx, padX, cursorY, labelW, group.rowHeight, 12);
    ctx.fillStyle = `${group.color}24`;
    ctx.fill();
    ctx.strokeStyle = `${group.color}66`;
    ctx.stroke();

    ctx.fillStyle = group.color;
    ctx.font = '900 44px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(group.label, padX + labelW / 2, cursorY + group.rowHeight / 2);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";

    if (group.items.length === 0) {
      ctx.fillStyle = "#3c3c58";
      ctx.font = '600 16px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText("—", padX + labelW + 24, cursorY + group.rowHeight / 2 + 5);
    } else {
      group.items.forEach((item, idx) => {
        const col = idx % colsPerRow;
        const line = Math.floor(idx / colsPerRow);
        const x = padX + labelW + 16 + col * (tileW + tileGap);
        const y = cursorY + 14 + line * (tileH + tileGap);
        drawCoverOrFallback(
          ctx,
          covers.get(item.id) ?? null,
          item.title,
          group.color,
          x,
          y,
          tileW,
          tileH,
          8,
        );

        // Subtle title bar at bottom of cover
        ctx.fillStyle = "rgba(6,6,10,0.78)";
        ctx.fillRect(x, y + tileH - 24, tileW, 24);
        ctx.fillStyle = "#f0f0f6";
        ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(truncateText(ctx, item.title, tileW - 10), x + 5, y + tileH - 8);
      });
    }

    cursorY += group.rowHeight + 12;
  }

  ctx.fillStyle = "#525270";
  ctx.font = '600 15px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(labels.footerText, padX, height - 28);

  return canvas;
}
