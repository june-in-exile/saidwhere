/* For the browser tests. The boxes for text are on the paper below the cassette, which one of its keys brings. So a test that types there presses that key first, as a reader has to: without the key it fails */
export async function paper(p) {
  await p.locator('#paper, #paste, #check').filter({ visible: true }).first().waitFor();
  for (const k of ['#paste', '#check']) if (!await p.isVisible('#paper') && await p.isVisible(k)) await p.click(k);
}
function pressing(p) { const fill = p.fill.bind(p); p.fill = async (to, ...rest) => { if (/^#[ts]text$/.test(to) && !await p.isVisible(to)) await paper(p); return fill(to, ...rest) }; return p }
/* Every page of this browser types that way */
export function typing(browser) {
  const make = browser.newContext.bind(browser);
  browser.newContext = async o => { const c = await make(o), open = c.newPage.bind(c); c.newPage = async () => pressing(await open()); return c };
  return browser;
}
