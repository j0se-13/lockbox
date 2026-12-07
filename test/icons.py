import base64, time
from playwright.sync_api import sync_playwright
src = open('/home/claude/lockbox/test/ui.py').read().split('mock = """')[1].split('""" % vault')[0]
mock = src % base64.b64encode(open('/tmp/ui_after.kdbx','rb').read()).decode()
png = open('test/icons/chase.png','rb').read(); ico = open('test/icons/github.ico','rb').read()
SH='test/shots/'; errs=[]; served=[]
def server(route):
    u = route.request.url; served.append(u)
    if 'chase.com' in u: route.fulfill(status=200, body=png, headers={'content-type':'image/png','access-control-allow-origin':'*'})
    elif 'github.com' in u: route.fulfill(status=200, body=ico, headers={'content-type':'image/x-icon','access-control-allow-origin':'*'})
    else: route.fulfill(status=404, body='no', headers={'access-control-allow-origin':'*'})
def ddg(route):
    route.fulfill(status=200, body=ico, headers={'content-type':'image/x-icon'})
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    c = b.new_context(viewport={'width':1360,'height':860}); c.add_init_script(mock)
    c.route('https://icons.j0se.win/**', server); 
    m = c.new_page(); m.on('pageerror', lambda e: errs.append(str(e))); m.on('console', lambda x: errs.append(x.text) if x.type=='error' else None)
    m.goto('file:///home/claude/lockbox/dist/Lockbox.test.html')
    m.click('text=Open a vault (.kdbx)'); m.fill('input[type=password]','correct horse battery'); m.click('button.big')
    m.wait_for_selector('.shell'); time.sleep(0.8)
    assert m.locator('.avatar').count() == 0, 'no tiles anywhere'
    m.click('button[title=Settings]')
    m.fill('input[aria-label="Icon server URL"]', 'https://icons.j0se.win'); m.keyboard.press('Tab')
    m.click('.modal button:text-is("Test")'); m.wait_for_selector('.modal :text("Icon server works")', timeout=10000)
    m.click('.modal button:has-text("Get all icons")'); m.wait_for_selector('.modal :text("Added icons")', timeout=10000)
    print('settings msg:', m.locator('.modal .set-row .small.muted').last.inner_text())
    m.screenshot(path=SH+'20-icon-settings.png')
    m.keyboard.press('Escape'); time.sleep(0.5)
    print('tiles after icons:', m.locator('.avatar').count())
    # new login, auto icon
    m.click('#new-btn'); m.click('#new-menu button:has-text("Login")')
    m.fill('input[aria-label=Title]','GitHub'); m.fill('input[aria-label=website]','https://github.com/login')
    m.click('.top-actions button:text-is("Save")'); time.sleep(1.5)
    m.click('button[aria-label="More actions"]'); m.click('.menu.open button:has-text("KeePassXC icon")')
    m.wait_for_selector('.modal .avatar.has-img', timeout=10000); print('auto icon saved for new login: yes'); m.keyboard.press('Escape')
    # upload icon for Amex card
    m.click('.row:has-text("Amex Gold")'); m.click('button[aria-label="More actions"]'); m.click('.menu.open button:has-text("KeePassXC icon")')
    with m.expect_file_chooser() as fc: m.click('.modal button:has-text("Upload image")')
    fc.value.set_files('test/icons/chase.png'); time.sleep(0.6)
    m.click('.row:has-text("Chase")'); time.sleep(0.4)
    m.screenshot(path=SH+'21-icons.png')
    m.emulate_media(color_scheme='dark'); m.click('.row:has-text("GitHub")'); time.sleep(0.3); m.screenshot(path=SH+'22-icons-dark.png')
    m.wait_for_selector('.sync:has(.dot.ok)', timeout=15000); time.sleep(0.6)
    open('/tmp/icons.kdbx','wb').write(bytes(m.evaluate('Array.from(window.__file.bytes)')))
    print('server requests:', [u.split('?')[1] for u in served])
    b.close()
print('errors', errs)
