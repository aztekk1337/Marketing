// Run against a local Streamlit instance with Playwright and Chromium installed.
// All requests to the quote service are intercepted; no real submissions are sent.
const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

async function main() {
    const browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE,
        args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const url = process.argv[2] || "http://127.0.0.1:8662/";
    const posts = [];
    async function visit(width, args = "") {
        const context = await browser.newContext({viewport:{width,height:844},isMobile:width<600,
            hasTouch:width<600,reducedMotion:"reduce"});
        await context.route(/https:\/\/(api\.web3forms\.com|formsubmit\.co)\//, async route => {
            if (route.request().method() === "POST") posts.push(route.request().postDataJSON());
            await route.fulfill({status:200,contentType:"application/json",
                body:JSON.stringify({success:true,message:"Fixture only"}),
                headers:{"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"POST, OPTIONS"}});
        });
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror", error => errors.push(error.message));
        await page.goto(url + args);
        await page.locator("#az[data-ready='1']").waitFor({timeout:25000});
        return {page,context,errors};
    }
    try {
        let {page,context,errors} = await visit(390);
        assert.match(await page.locator("h1").innerText(), /Websites that work for you/);
        assert.equal(await page.locator(".plan-card").count(),3);
        assert.equal(await page.locator("#estimate-tools").getAttribute("open"),null);
        await page.locator("[data-nav]").click();
        assert.equal(await page.locator("[data-nav]").getAttribute("aria-expanded"),"true");
        await page.keyboard.press("Escape");
        assert.equal(await page.locator("[data-nav]").getAttribute("aria-expanded"),"false");
        assert.equal(await page.locator("#include").isChecked(),false);
        await page.locator("#customer").fill("QA Visitor");
        await page.locator("#reply").fill("fixture@example.com");
        await page.locator("#sendQuote").click();
        assert.match(await page.locator("#delivery").innerText(), /short project description/);
        assert.equal(posts.length,0);
        await page.locator("#idea").fill("A portfolio for a local florist.");
        await page.locator("#sendQuote").click();
        await page.locator("#newQuote").waitFor({state:"visible"});
        assert.match(await page.locator("#delivery").innerText(), /AZ-[A-F0-9]{10}/);
        assert.equal(posts.length,1);
        assert.doesNotMatch(posts[0].message,/Barber|Mesa|Starter|Estimate/);
        assert.match(posts[0].message,/local florist/);
        await page.locator("#language").click();
        assert.match(await page.locator("#delivery").innerText(), /Solicitud aceptada/);
        assert.equal(posts.length,1);
        assert.deepEqual(errors,[]);
        await context.close();

        ({page,context,errors} = await visit(320,"?lang=es&demo=Car%20Detailing"));
        assert.equal(await page.locator("#az").getAttribute("lang"),"es");
        assert.match(await page.locator("h1").innerText(), /Sitios web/);
        for (const selector of ["h1",".hero-actions","#pricing h2","#contact h2"]) {
            const bounds=await page.locator(selector).boundingBox();
            assert(bounds && bounds.x>=0 && bounds.x+bounds.width<=321, selector+" fits");
        }
        await page.locator("#try").click();
        assert.match(await page.locator(".receipt").innerText(), /Solo simulación/);
        assert.equal(posts.length,1);
        await page.locator("[data-quote='demo']").click();
        assert(await page.locator("#include").isChecked());
        await page.locator("#request details summary").click();
        assert.match(await page.locator("#review").innerText(), /Detallado de autos/);
        assert.doesNotMatch(await page.locator("#review").innerText(), /Apex Auto Spa|Mesa Barber Co/);
        assert.deepEqual(errors,[]);
        await context.close();

        ({page,context,errors} = await visit(1180,"?lang=es"));
        await page.locator("[data-package='1']").click();
        assert.equal(await page.locator("#plan").inputValue(),"1");
        await page.locator("[data-quote='estimate']").click();
        await page.locator("#request details summary").click();
        assert.match(await page.locator("#review").innerText(), /Crecimiento/);
        assert.doesNotMatch(await page.locator("#review").innerText(), /Barbería/);
        assert.deepEqual(errors,[]);
        await context.close();
        console.log("PASS: 320px and 390px phone layouts, desktop Spanish, demo-only actions, clean quote payload, no duplicate send.");
    } finally { await browser.close(); }
}

main().catch(err=>{console.error(err);process.exitCode=1});
