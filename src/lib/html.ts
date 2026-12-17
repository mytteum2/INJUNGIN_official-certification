import sanitizeHtml from "sanitize-html";

const IMG_SRC = /^\/uploads\/[0-9a-f-]{36}\.(jpg|png|webp)$/;
const COLOR = [/^#[0-9a-f]{3,8}$/i, /^rgba?\([\d\s,.%]+\)$/i];

export function cleanHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      "p", "br", "div", "span", "b", "strong", "i", "em", "u", "s", "strike", "sub", "sup", "font",
      "ul", "ol", "li", "h2", "h3", "blockquote", "hr", "table", "thead", "tbody", "tr", "td", "th", "img",
    ],
    allowedAttributes: {
      "*": ["style"],
      img: ["src", "alt"],
      font: ["color", "size"],
      td: ["colspan", "rowspan", "style"],
      th: ["colspan", "rowspan", "style"],
    },
    allowedStyles: {
      "*": {
        "text-align": [/^(left|right|center|justify)$/],
        color: COLOR,
        "background-color": COLOR,
        "font-size": [/^\d+(\.\d+)?(px|pt|em|rem|%)$/],
        "font-weight": [/^(bold|normal|\d+)$/],
        "font-style": [/^(italic|normal)$/],
        "text-decoration": [/^[a-z\- ]+$/],
      },
    },
    allowedSchemes: [],
    exclusiveFilter: (f) => f.tag === "img" && !IMG_SRC.test(f.attribs.src ?? ""),
  });
}

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// 예전 일반 텍스트 시공 내용도 HTML로 변환해 표시/편집할 수 있게 함
export function richHtml(content: string): string {
  const html = /<[a-z][\s\S]*>/i.test(content) ? content : esc(content).replace(/\r?\n/g, "<br>");
  return cleanHtml(html);
}

export function isEmptyHtml(html: string): boolean {
  const text = sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).replace(/&nbsp;|\s/g, "");
  return !text && !/<img\s/i.test(html);
}

export function extractFiles(html: string): string[] {
  return [...html.matchAll(/\/uploads\/([0-9a-f-]{36}\.(?:jpg|png|webp))/g)].map((m) => m[1]);
}
