import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Markdown } from "@/features/markdown/Markdown";

function md(text: string) {
  return render(<Markdown>{text}</Markdown>).container;
}

describe("Markdown seguro (FR-020, research §6)", () => {
  it("HTML bruto aparece como texto e não vira elemento", () => {
    const c = md('Antes <script>alert(1)</script> e <img src=x onerror="alert(2)"> depois');
    expect(c.querySelector("script")).toBeNull();
    expect(c.querySelector("img")).toBeNull();
    expect(c.textContent).toContain("<script>alert(1)</script>");
    expect(c.textContent).toContain('<img src=x onerror="alert(2)">');
  });

  it("links javascript:, data: e ftp: não viram <a> clicável", () => {
    const c = md("[a](javascript:alert(1)) [b](data:text/html,oi) [c](ftp://x.org/f)");
    expect(c.querySelectorAll("a")).toHaveLength(0);
    expect(c.textContent).toContain("a");
    expect(c.textContent).toContain("b");
    expect(c.textContent).toContain("c");
  });

  it("links http(s) abrem em nova aba sem expor a origem", () => {
    const c = md("[site](https://example.org) e [antigo](http://example.org)");
    const links = c.querySelectorAll("a");
    expect(links).toHaveLength(2);
    for (const a of links) {
      expect(a).toHaveAttribute("target", "_blank");
      expect(a).toHaveAttribute("rel", "noopener noreferrer");
    }
    expect(links[0]).toHaveAttribute("href", "https://example.org");
  });

  it("autolink GFM também segue a regra", () => {
    const c = md("veja https://example.org/x");
    expect(c.querySelector("a")).toHaveAttribute("target", "_blank");
  });

  it("imagens viram só o texto alternativo", () => {
    const c = md("![diagrama da arquitetura](https://example.org/a.png)");
    expect(c.querySelector("img")).toBeNull();
    expect(c.textContent).toContain("diagrama da arquitetura");
  });

  it("tabelas GFM renderizam", () => {
    const c = md("| A | B |\n|---|---|\n| 1 | 2 |");
    expect(c.querySelector("table")).not.toBeNull();
    expect(c.querySelectorAll("td")).toHaveLength(2);
  });

  it("código usa .mono; títulos e parágrafos usam a escala do protótipo", () => {
    const c = md("## Título\n\nTexto com `x = 1`.\n\n```\nbloco\n```\n\n### Sub\n\n- item");
    expect(c.querySelector("h2")).toHaveClass("section-title", "sm");
    expect(c.querySelector("h3")).toHaveClass("card-title");
    expect(c.querySelector("p")).toHaveClass("body-lg");
    expect(c.querySelector("li")).toHaveClass("body-lg");
    expect(c.querySelector("p code")).toHaveClass("mono");
    expect(c.querySelector("pre")).toHaveClass("mono");
  });
});
