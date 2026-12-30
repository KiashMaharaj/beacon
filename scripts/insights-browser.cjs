// Local only. Synthetic auth and RPC, real UI and public place list.
const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
const rows = require("../public/places.json").filter(
  (x) => !x[4].includes("Parks"),
);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const u = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "ops@example.invalid",
  app_metadata: {},
  user_metadata: {},
  factors: [{ id: "fixture", factor_type: "totp", status: "verified" }],
};
const session = {
  user: u,
  access_token:
    b64({ alg: "HS256" }) +
    "." +
    b64({ sub: u.id, exp: Math.floor(Date.now() / 1000) + 3600 }) +
    ".YWJj",
  refresh_token: "fixture",
  token_type: "bearer",
  expires_in: 3600,
};
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  try {
    for (const width of [390, 1366, 320]) {
      const page = await browser.newPage({
        viewport: { width, height: width === 1366 ? 980 : 840 },
        colorScheme: width === 390 ? "dark" : "light",
      });
      let count = 0,
        assets = 0,
        errors = [],
        denied = false;
      page.on("pageerror", (e) => {
        console.log(e.message.slice(0, 100));
        errors.push(e.name);
      });
      page.setDefaultTimeout(7000);
      await page.route("**/*", (r) => {
        const req = r.request(),
          url = new URL(req.url()),
          p = url.pathname;
        if (url.origin === "http://127.0.0.1:3050") {
          if (p === "/places.json") assets++;
          return r.continue();
        }
        if (url.origin !== "https://pilot.invalid") return r.abort();
        let data;
        if (p.endsWith("/token") || p.endsWith("/verify")) data = session;
        else if (p.endsWith("/user")) data = u;
        else if (p.endsWith("/challenge"))
          data = {
            id: "test",
            expires_at: Math.floor(Date.now() / 1000) + 120,
          };
        else if(p.endsWith("/events")){
          assert.notEqual(width,320);
          const {op}=req.postDataJSON();
          data=op==="review"?[{id:"event",title:"Fictional Park Day",venue:"Example Hall",starts:new Date(Date.now()+604800000).toISOString(),state:"Pending"}]:true;
        }
        else if (p.endsWith("/branch_review")) {
          assert.notEqual(width, 320);
          const { op } = req.postDataJSON();
          data =
            op === "queue"
              ? [
                  {
                    id: "fixture",
                    business: "Fictional Clinic",
                    town: "Durban",
                    branch: "za-vetcare-sherwood",
                    sector: "Clinic",
                    submitted: new Date().toISOString(),
                  },
                ]
              : true;
        } else if (p.endsWith("/insights")) {
          let { op } = req.postDataJSON();
          if (op === "accept") data = true;
          else if (op === "read") {
            count++;
            data = denied
              ? null
              : {
                  asOf: "2026-12-30T12:00Z",
                  owner: width !== 320,
                  accounts: 1320,
                  confirmed: 1244,
                  recent: 678,
                  newAccounts: 161,
                  pets: 1517 + count,
                  owners: 1006,
                  providers: 84,
                  verifiedBusinesses: 31,
                  links: 311,
                  confirmedVisits: 26,
                  opted: 9,
                  team: [],
                  reports: [13, 4, 38],
                  species: [910, 503, 105],
                  connected: [270, 27, 43],
                  logging: 19,
                  cohorts: [
                    [3, 24, 10, 2],
                    [2, 32, 18, 0],
                    [1, 51, 38, 4],
                    [0, 45, 22, 1],
                  ],
                  sectors: { Clinic: 41, Grooming: 28, Boarding: 15 },
                  verified: rows.slice(0, 31).map((x) => x[0]),
                };
          } else throw Error("unexpected action");
        } else throw Error(p);
        return r.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(data),
        });
      });
      const shot = (name) =>
        page.screenshot({
          path: "/tmp/ops-" + width + "-" + name + ".png",
          fullPage: true,
        });
      await page.goto(
        "http://127.0.0.1:3050/operations" + (width === 320 ? "#" + u.id : ""),
      );
      await page.waitForLoadState("networkidle");
      await shot("login");
      await page.fill("[name=email]", u.email);
      await page.fill("[name=password]", "fixture-only");
      await page.getByText("Continue", { exact: true }).press("Enter");
      await page.fill("[name=code]", "123456");
      await page.getByText("Verify", { exact: true }).click();
      if (width === 320) {
        assert(!page.url().includes("#"));
        await page.getByText("Accept analyst access").click();
      }
      await page.getByText("Regional reach").waitFor();
      assert.equal(count, 1);
      assert.equal(assets, 1);
      assert.equal(
        await page.getByText(/Staff access/).count(),
        width === 320 ? 0 : 1,
      );
      await page.evaluate(() => document.fonts.ready);
      await shot("overview");
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.locator("select").first().selectOption({ label: "Vets" });
      await page.locator("select").nth(1).selectOption({ label: "Durban" });
      await page.getByText("Public report preview").click();
      assert.doesNotMatch(
        await page.locator("pre").innerText(),
        /accounts|customer names|@|active links|1518/i,
      );
      await page.evaluate(() =>
        document.dispatchEvent(new Event("visibilitychange")),
      );
      await page.waitForFunction(
        () =>
          document
            .querySelectorAll("strong")[2]
            .textContent.replace(/\D/g, "") === "1519",
      );
      assert.equal(assets, 1);
      const review = page.getByText("Business verification", { exact: true });
      assert.equal(await review.count(), width === 320 ? 0 : 1);
      if (width !== 320) {
        await review.click();
        await page.getByText(/Fictional Clinic/).click();
        await page.getByLabel("Private branch code").waitFor();
        await shot("review");
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        await page.getByText("Approve for 90 days").click();
        assert(
          await page
            .getByLabel("Private branch code")
            .evaluate((e) => !e.validity.valid),
        );
      }
      const moderation=page.getByText("Event moderation",{exact:true});
      assert.equal(await moderation.count(),width===320?0:1);
      if(width!==320){
        await moderation.click();
        await page.getByText("Fictional Park Day").waitFor();
        page.once("dialog",d=>d.accept());
        await page.getByText("Approve",{exact:true}).click();
        await page.getByText("Event updated.").waitFor();
      }
      denied = true;
      await page.getByText("Refresh", { exact: true }).click();
      await page.getByText("Access denied").waitFor();
      assert.equal(await page.getByText("Network overview").count(), 0);
      assert.deepEqual(errors, []);
      console.log(
        "PASS",
        width,
        "initial snapshot + focus + denial",
        count,
        "directory fetches",
        assets,
      );
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
