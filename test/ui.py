import base64, json, sys, time, subprocess
from playwright.sync_api import sync_playwright
DIST = 'file:///home/claude/lockbox/dist/Lockbox.test.html'
SH = '/home/claude/lockbox/test/shots/'
vault = base64.b64encode(open('/tmp/lb_test.kdbx','rb').read()).decode()
mock = """
(() => {
  const b64 = '%s';
  let bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  let mtime = 1700000000000;
  window.__file = { get bytes(){return bytes}, set(b){ bytes=b; mtime += 5000; }, writes: 0 };
  const handle = { kind:'file', name:'Personal.kdbx',
    async getFile(){ return new File([bytes], 'Personal.kdbx', {lastModified: mtime}); },
    async createWritable(){ const chunks=[]; return { async write(d){ chunks.push(new Uint8Array(d instanceof ArrayBuffer ? d : d.buffer || d)); }, async close(){ const n=chunks.reduce((a,c)=>a+c.length,0); const o=new Uint8Array(n); let p=0; for(const c of chunks){o.set(c,p);p+=c.length;} bytes=o; mtime+=1000; window.__file.writes++; } }; },
    async queryPermission(){ return 'granted'; }, async requestPermission(){ return 'granted'; } };
  window.showOpenFilePicker = async () => [handle];
  window.showSaveFilePicker = async () => handle;
  window.__handle = handle;
})();
""" % vault
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width':1360,'height':860}, permissions=['clipboard-read','clipboard-write'])
    ctx.add_init_script(mock)
    pg = ctx.new_page()
    pg.on('console', lambda m: errors.append(m.text) if m.type in ('error','warning') else None)
    pg.on('pageerror', lambda e: errors.append('PAGEERROR '+str(e)))
    pg.goto(DIST)
    pg.wait_for_selector('.lock-card')
    pg.screenshot(path=SH+'01-lock.png')
    pg.click('text=Open a vault (.kdbx)')
    pg.fill('input[type=password]', 'wrong')
    pg.click('button.big')
    pg.wait_for_selector('.err:not(:empty)', timeout=15000)
    print('wrong pw:', pg.inner_text('.err'))
    pg.screenshot(path=SH+'02-unlock-error.png')
    pg.fill('input[type=password]', 'correct horse battery')
    pg.click('button.big')
    pg.wait_for_selector('.shell', timeout=15000)
    pg.click('.row:has-text("Chase")')
    pg.wait_for_selector('.item-head')
    pg.screenshot(path=SH+'03-login.png')
    # reveal password & security answer
    pg.click('.field:has-text("password") button.act:text-is("REVEAL")')
    print('pw shown:', pg.inner_text('.field:has(.pw) .f-value'))
    pg.click('.field:has-text("first pet") button.act:text-is("REVEAL")')
    print('otp:', pg.inner_text('.otp-code'))
    pg.screenshot(path=SH+'04-login-revealed.png')
    # edit: add security question with generated answer
    pg.click(".top-actions button:text-is(\"Edit\")")
    pg.click('text=Add security question')
    qs = pg.locator('.q-edit input[list]')
    qs.nth(qs.count()-1).fill('What city were you born in?')
    pg.screenshot(path=SH+'05-edit.png', full_page=True)
    pg.click('.ed-field:has-text("password") button:has-text("Generate")')
    pg.wait_for_selector('.gen-pop.open')
    pg.click('.gen-pop .seg button:has-text("Memorable")')
    pg.screenshot(path=SH+'06-generator.png')
    pg.click('.gen-pop button:has-text("Use this password")')
    newpw = pg.input_value('.ed-field:has-text("password") .secret-input input')
    print('new pw:', newpw)
    pg.click('.top-actions button:text-is("Save")')
    pg.wait_for_selector('.sync:has(.dot.ok)', timeout=15000)
    time.sleep(0.5)
    print('writes:', pg.evaluate('window.__file.writes'))
    # new card
    pg.click('#new-btn'); pg.click('#new-menu button:has-text("Credit Card")')
    pg.fill('input[aria-label=Title]', 'Amex Gold')
    pg.fill('input[aria-label="cardholder name"]', 'Jose Example')
    pg.fill('input[aria-label=number]', '378282246310005')
    pg.fill('input[aria-label="expiry date"]', '08/29')
    pg.fill('input[aria-label="verification number"]', '1234')
    pg.click('.top-actions button:text-is("Save")')
    pg.wait_for_selector('.item-head h1:has-text("Amex Gold")')
    pg.screenshot(path=SH+'07-card.png')
    # identity + note
    pg.click('#new-btn'); pg.click('#new-menu button:has-text("Identity")')
    pg.fill('input[aria-label="first name"]', 'Jose'); pg.fill('input[aria-label="last name"]', 'Example'); pg.fill('input[aria-label=email]', 'jose@example.com')
    pg.click('.top-actions button:text-is("Save")')
    pg.wait_for_selector('.item-head h1:has-text("Jose Example")')
    # weak + reused logins for watchtower
    for t,pw in [('Old forum','password123'),('Gym','password123'),('Pizza','http')]:
        pg.click('#new-btn'); pg.click('#new-menu button:has-text("Login")')
        pg.fill('input[aria-label=Title]', t); pg.fill('input[aria-label=username]', 'jose')
        pg.fill('.ed-field:has-text("password") .secret-input input', pw)
        if t=='Pizza': pg.fill('input[aria-label=website]','http://pizza.example')
        pg.click('.top-actions button:text-is("Save")')
        pg.wait_for_selector(f'.item-head h1:has-text("{t}")')
    pg.click('.nav:has-text("Watchtower")')
    pg.wait_for_selector('.hero-grid')
    pg.screenshot(path=SH+'08-watchtower.png')
    # search
    pg.keyboard.press('Control+k'); pg.keyboard.type('amex')
    print('search rows:', pg.locator('.row').count())
    pg.keyboard.press('Enter')
    pg.screenshot(path=SH+'09-search.png')
    # external change merge: simulate phone adding an entry
    pg.wait_for_selector('.sync:has(.dot.ok)', timeout=15000); time.sleep(0.6)
    open('/tmp/ui_after.kdbx','wb').write(bytes(pg.evaluate('Array.from(window.__file.bytes)')))
    # dark mode + mobile
    pg.emulate_media(color_scheme='dark')
    pg.click('.row:has-text("Chase")') if pg.locator('.row:has-text("Chase")').count() else None
    pg.keyboard.press('Escape')
    pg.click('.nav:has-text("All Items")'); pg.click('.row:has-text("Chase")')
    pg.screenshot(path=SH+'10-dark.png')
    pg.click('button[title=Settings]'); pg.screenshot(path=SH+'11-settings.png'); pg.keyboard.press('Escape')
    pg.click('.nav:has-text("Password generator")'); pg.screenshot(path=SH+'12-gen-modal.png'); pg.keyboard.press('Escape')
    m = ctx.new_page(); m.set_viewport_size({'width':390,'height':844}); m.goto(DIST)
    m.click('text=Open a vault (.kdbx)'); m.fill('input[type=password]','correct horse battery'); m.click('button.big')
    m.wait_for_selector('.shell'); m.screenshot(path=SH+'13-mobile-list.png'); m.click('.row:has-text("Chase")'); m.screenshot(path=SH+'14-mobile-detail.png')
    # lock
    pg.click('button:has-text("Lock now")'); pg.wait_for_selector('.vault-pill'); pg.screenshot(path=SH+'15-locked.png')
    b.close()
print('ERRORS:', errors)
