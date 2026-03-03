import asyncio
from playwright.async_api import async_playwright
import csv
import json
import random
from collections import defaultdict

OUTPUT_CSV = "breadcrumb_results.csv"
FAILED_CSV = "breadcrumb_failed.csv"

STORES = {
    "independent": ["7492"],
    "nofrills": ["3978"],
    "superstore": ["1584"]
}

STORE_PREFIXES = {
    "independent": "https://www.yourindependentgrocer.ca/en/",
    "nofrills": "https://www.nofrills.ca/en/",
    "superstore": "https://www.realcanadiansuperstore.ca/en/"
}

csv_lock = asyncio.Lock()
fail_lock = asyncio.Lock()

def load_data():
    with open("products.json", "r", encoding="utf-8") as f:
        products = json.load(f)
    with open("prices.json", "r", encoding="utf-8") as f:
        prices = json.load(f)
    return products, prices

def build_task_list(products, prices):
    product_map = {p["product_num"]: p for p in products if "category_path" not in p}
    price_map = defaultdict(list)

    for p in prices:
        pn = p.get("product_num")
        sn = str(p.get("store_num"))
        if pn and sn in sum(STORES.values(), []):
            price_map[pn].append(sn)

    tasks = []

    for product_num, product in product_map.items():
        link = product.get("product_link")
        if not link:
            continue

        store_links = []
        for store_key, ids in STORES.items():
            for sid in price_map.get(product_num, []):
                if sid in ids:
                    url = STORE_PREFIXES[store_key] + link
                    store_links.append(url)

        if store_links:
            tasks.append({
                "product_num": product_num,
                "urls": list(set(store_links))
            })

    random.shuffle(tasks)
    return tasks

async def scrape_breadcrumb(page, url):
    await page.goto(url, timeout=60000)
    await page.wait_for_load_state("domcontentloaded")
    await page.wait_for_timeout(random.uniform(1500, 2500))

    try:
        await page.click('button:has-text("Close")', timeout=3000)
        await page.wait_for_timeout(1000)
    except:
        pass

    for _ in range(3):
        script_tags = await page.query_selector_all('script[type="application/ld+json"]')
        for tag in script_tags:
            try:
                content = await tag.inner_text()
                data = json.loads(content)

                def is_breadcrumb(item):
                    return item.get("@type", "").lower() == "breadcrumblist"

                if isinstance(data, dict) and is_breadcrumb(data):
                    return [i.get("name", "").strip() for i in data.get("itemListElement", []) if i.get("name")]

                if isinstance(data, list):
                    for d in data:
                        if isinstance(d, dict) and is_breadcrumb(d):
                            return [i.get("name", "").strip() for i in d.get("itemListElement", []) if i.get("name")]
            except:
                continue

        await page.wait_for_timeout(random.uniform(1000, 2000))

    raise ValueError("Breadcrumb not found")

async def worker(name, queue, context):
    page = await context.new_page()

    while not queue.empty():
        task = await queue.get()
        product_num = task["product_num"]
        urls = task["urls"]
        success = False

        for url in urls:
            try:
                breadcrumb = await scrape_breadcrumb(page, url)
                async with csv_lock:
                    with open(OUTPUT_CSV, "a", newline="", encoding="utf-8") as f:
                        writer = csv.DictWriter(f, fieldnames=["product_num", "url", "category_path"])
                        if f.tell() == 0:
                            writer.writeheader()
                        writer.writerow({
                            "product_num": product_num,
                            "url": url,
                            "category_path": json.dumps(breadcrumb)
                        })
                success = True
                break
            except Exception:
                await asyncio.sleep(random.uniform(3.0, 6.0))

        if not success:
            async with fail_lock:
                with open(FAILED_CSV, "a", newline="", encoding="utf-8") as f:
                    writer = csv.DictWriter(f, fieldnames=["product_num", "urls"])
                    if f.tell() == 0:
                        writer.writeheader()
                    writer.writerow({
                        "product_num": product_num,
                        "urls": json.dumps(urls)
                    })

        await asyncio.sleep(random.uniform(1.0, 2.5))

    await page.close()

async def auto_select_store(page, site_url, search_query, store_name_contains):
    await page.goto(site_url)
    await page.wait_for_load_state("domcontentloaded")

    try:
        await page.click('button:has-text("Choose Store")', timeout=5000)
    except:
        await page.click('button:has-text("Select Store")', timeout=5000)

    await page.wait_for_timeout(1000)
    await page.fill('input[placeholder*="postal code"]', search_query)
    await page.wait_for_timeout(1500)

    store_cards = await page.query_selector_all('div[class*="storeCard"]')
    for card in store_cards:
        name = (await card.inner_text()).lower()
        if store_name_contains.lower() in name:
            await card.click()
            await page.wait_for_timeout(2000)
            try:
                await page.click('button:has-text("Make this my store")', timeout=5000)
            except:
                pass
            return True

    return False

async def set_store_for_all_domains(context):
    targets = [
        {
            "site": "https://www.realcanadiansuperstore.ca/",
            "search": "Regina SK",
            "match": "Prince of Wales"
        },
        {
            "site": "https://www.yourindependentgrocer.ca/",
            "search": "Regina SK",
            "match": "Jackson"
        }
    ]

    for target in targets:
        page = await context.new_page()
        await auto_select_store(
            page,
            target["site"],
            target["search"],
            target["match"]
        )
        await page.close()

async def main():
    products, prices = load_data()
    task_list = build_task_list(products, prices)

    task_queue = asyncio.Queue()
    for task in task_list:
        await task_queue.put(task)

    async with async_playwright() as p:
        browser = await p.chromium.connect_over_cdp("http://localhost:9222")
        context = browser.contexts[0]

        workers = [worker(f"Worker-{i+1}", task_queue, context) for i in range(5)]
        await asyncio.gather(*workers)

if __name__ == "__main__":
    asyncio.run(main())
