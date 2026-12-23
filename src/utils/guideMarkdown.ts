import { defaultLang, getLocalizedUrl, type SupportedLanguage } from "../i18n/languages";

const NON_LOCALIZED_PREFIXES = [
  "/colombo-airport-transfer",
  "/colombo-airport-to-",
  "/booking-confirmation",
];

export function localizeGuideHref(href: string, lang: SupportedLanguage = defaultLang): string {
  if (!href || lang === defaultLang || !href.startsWith("/")) return href;
  if (NON_LOCALIZED_PREFIXES.some((prefix) => href.startsWith(prefix))) {
    return href;
  }
  return getLocalizedUrl(lang, href);
}

export function formatInline(
  text: string,
  lang: SupportedLanguage = defaultLang
): string {
  return text
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label: string, rawHref: string) => {
      const href = localizeGuideHref(rawHref, lang);
      const isExternal = /^https?:\/\//i.test(href);
      const extraAttrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : "";
      return `<a href="${href}" class="guide-inline-link"${extraAttrs}>${label}</a>`;
    })
    .replace(/`([^`]+)`/g, '<code class="guide-inline-code">$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

export function formatGuideContent(
  raw: string,
  lang: SupportedLanguage = defaultLang,
  tableAriaLabel = "Comparison table"
): string {
  const blocks = raw.replace(/\r\n/g, "\n").trim().split(/\n{2,}/);
  const htmlBlocks: string[] = [];

  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trimEnd());
    const nonEmpty = lines.filter((l) => l.trim().length > 0);
    if (!nonEmpty.length) continue;

    // Markdown table
    if (
      nonEmpty.length >= 2 &&
      nonEmpty[0].trim().startsWith("|") &&
      /^\|?[\s:-]+\|[\s|:-]+\|?$/.test(nonEmpty[1].trim())
    ) {
      const parseRow = (row: string) =>
        row
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => formatInline(c.trim(), lang));

      const headers = parseRow(nonEmpty[0]);
      const bodyRows = nonEmpty
        .slice(2)
        .filter((r) => r.trim().startsWith("|"))
        .map(parseRow);

      const thead = `<thead><tr>${headers
        .map((h) => `<th scope="col">${h}</th>`)
        .join("")}</tr></thead>`;
      const tbody = `<tbody>${bodyRows
        .map(
          (cells) =>
            `<tr>${cells
              .map((cell, idx) =>
                idx === 0 ? `<th scope="row">${cell}</th>` : `<td>${cell}</td>`
              )
              .join("")}</tr>`
        )
        .join("")}</tbody>`;
      htmlBlocks.push(
        `<div tabindex="0" role="region" aria-label="${tableAriaLabel}" class="pricing-table-container guide-table-wrap"><table class="pricing-table guide-table">${thead}${tbody}</table></div>`
      );
      continue;
    }

    // Subheading ###
    if (nonEmpty.length === 1 && /^###\s+/.test(nonEmpty[0].trim())) {
      htmlBlocks.push(
        `<h3>${formatInline(nonEmpty[0].trim().replace(/^###\s+/, ""), lang)}</h3>`
      );
      continue;
    }

    // Heading + following lines in same block
    if (/^###\s+/.test(nonEmpty[0].trim()) && nonEmpty.length > 1) {
      htmlBlocks.push(
        `<h3>${formatInline(nonEmpty[0].trim().replace(/^###\s+/, ""), lang)}</h3>`
      );
      htmlBlocks.push(formatGuideContent(nonEmpty.slice(1).join("\n"), lang, tableAriaLabel));
      continue;
    }

    // Unordered list
    if (nonEmpty.every((l) => /^[-*]\s+/.test(l.trim()))) {
      const items = nonEmpty
        .map((l) => `<li>${formatInline(l.trim().replace(/^[-*]\s+/, ""), lang)}</li>`)
        .join("");
      htmlBlocks.push(`<ul>${items}</ul>`);
      continue;
    }

    // Ordered list
    if (nonEmpty.every((l) => /^\d+\.\s+/.test(l.trim()))) {
      const items = nonEmpty
        .map((l) => `<li>${formatInline(l.trim().replace(/^\d+\.\s+/, ""), lang)}</li>`)
        .join("");
      htmlBlocks.push(`<ol>${items}</ol>`);
      continue;
    }

    // Mixed intro line followed by unordered list
    if (nonEmpty.length > 1 && nonEmpty.slice(1).every((l) => /^[-*]\s+/.test(l.trim()))) {
      htmlBlocks.push(`<p>${formatInline(nonEmpty[0].trim(), lang)}</p>`);
      const items = nonEmpty
        .slice(1)
        .map((l) => `<li>${formatInline(l.trim().replace(/^[-*]\s+/, ""), lang)}</li>`)
        .join("");
      htmlBlocks.push(`<ul>${items}</ul>`);
      continue;
    }

    // Mixed intro line followed by ordered list
    if (nonEmpty.length > 1 && nonEmpty.slice(1).every((l) => /^\d+\.\s+/.test(l.trim()))) {
      htmlBlocks.push(`<p>${formatInline(nonEmpty[0].trim(), lang)}</p>`);
      const items = nonEmpty
        .slice(1)
        .map((l) => `<li>${formatInline(l.trim().replace(/^\d+\.\s+/, ""), lang)}</li>`)
        .join("");
      htmlBlocks.push(`<ol>${items}</ol>`);
      continue;
    }

    // Standard paragraph
    htmlBlocks.push(
      `<p>${nonEmpty.map((l) => formatInline(l.trim(), lang)).join("<br />")}</p>`
    );
  }

  return htmlBlocks.join("\n");
}
