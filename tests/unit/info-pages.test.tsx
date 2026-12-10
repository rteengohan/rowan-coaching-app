import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { HowItWorks } from "../../src/pages/HowItWorks.tsx";
import { Resources } from "../../src/pages/Resources.tsx";
import { Team } from "../../src/pages/Team.tsx";

function hrefs(c: HTMLElement): string[] {
  return Array.from(c.querySelectorAll("a")).map((a) => a.getAttribute("href") ?? "");
}
function mount(ui: ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>).container;
}

describe("info pages", () => {
  it("Resources has the key links", () => {
    const h = hrefs(mount(<Resources />));
    expect(h).toContain("https://github.com/rteengohan/rowan-coaching-app");
    expect(h).toContain("https://mcp-api.netlify.app/");
    expect(h).toContain("https://claude.ai/artifact/LfL5jrYCVci8WDbLwCWhWX");
    expect(h).toContain("/guide/");
  });

  it("How it works links to the guide and the demo", () => {
    const h = hrefs(mount(<HowItWorks />));
    expect(h).toContain("/guide/");
    expect(h).toContain("/demo/today");
  });

  it("external links use rel noopener and say they open in a new tab", () => {
    const c = mount(<Resources />);
    const ext = Array.from(c.querySelectorAll<HTMLAnchorElement>('a[href^="http"]'));
    expect(ext.length).toBeGreaterThan(10);
    for (const a of ext) {
      expect(a.getAttribute("rel") ?? "").toContain("noopener");
      expect(a.textContent ?? "").toContain("(opens in a new tab)");
    }
  });

  it("Team renders 21 cards as plain text", () => {
    const c = mount(<Team />);
    expect(c.querySelectorAll("article").length).toBe(21);
    expect(c.textContent).toContain("Arden");
    expect(c.textContent).toContain("Dream");
    expect(c.textContent).toContain("They never see client data");
    expect(c.textContent).toContain("Generated on");
    expect(c.textContent).toMatch(/Model: (Opus|Sonnet|Haiku)/);
  });

  it("the static guide has no script and links to the demo", () => {
    const html = readFileSync("public/guide/index.html", "utf8");
    expect(html.toLowerCase()).not.toContain("<script");
    expect(html).not.toMatch(/\son[a-z]+=/i);
    expect(html).toContain('href="/demo/today"');
  });
});
