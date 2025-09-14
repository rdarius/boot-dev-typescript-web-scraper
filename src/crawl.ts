import {JSDOM} from 'jsdom'
import pLimit from "p-limit";

export interface ExtractedPageData {
    url: string;
    h1: string;
    first_paragraph: string;
    outgoing_links: string[];
    image_urls: string[];
}

function removeTrailingSlash(url: string): string {
    return url.endsWith("/") && url.indexOf("/", 9) === url.length - 1
        ? url.slice(0, -1)
        : url;
}

export function normalizeURL(url: string): string {
    const parsed = new URL(url);
    let final = parsed.hostname;
    let path = parsed.pathname.split("/").filter((x) => x);
    if (path.length > 0) {
        final += "/" + path.join("/");
    }
    if (parsed.search) {
        final += path.length > 0 ? parsed.search : "/" + parsed.search;
    }
    return final;
}

export function getH1FromHTML(html: string): string {
    const dom = new JSDOM(html);
    const h1 = dom.window.document.body.querySelector('h1');
    if (h1) {
        return h1.innerHTML;
    }
    return '';
}

export function getFirstParagraphFromHTML(html: string): string {
    const dom = new JSDOM(html);
    const p = dom.window.document.body.querySelector('main p');
    if (p) {
        return p.innerHTML;
    } else {
        const secondaryP = dom.window.document.body.querySelector('p');
        if (secondaryP) {
            return secondaryP.innerHTML;
        }
    }
    return '';
}

export function getURLsFromHTML(html: string, baseURL: string): string[] {
    const urls: string[] = [];
    const dom = new JSDOM(html);
    const a = dom.window.document.querySelectorAll("a");

    for (const link of a) {
        const href = link.getAttribute("href");
        if (!href) continue;
        try {
            const urlObj = new URL(href, baseURL);
            urls.push(removeTrailingSlash(urlObj.toString()));
        } catch {
            console.error(`Invalid URL found: ${href}`);
        }
    }
    return urls;
}

export function getImagesFromHTML(html: string, baseURL: string): string[] {
    const urls = [];
    const dom = new JSDOM(html);
    const a = dom.window.document.body.querySelectorAll('img');

    for (const link of a) {
        const src = link.getAttribute("src");
        if (!src) continue;
        try {
            const urlObj = new URL(src, baseURL);
            urls.push(removeTrailingSlash(urlObj.toString()));
        } catch {
            console.error(`Invalid Image URL found: ${src}`);
        }
    }

    return urls;
}

export function extractPageData(html: string, pageURL: string): ExtractedPageData {
    return {
        url: pageURL,
        h1: getH1FromHTML(html),
        first_paragraph: getFirstParagraphFromHTML(html),
        outgoing_links: getURLsFromHTML(html, pageURL),
        image_urls: getImagesFromHTML(html, pageURL),
    };
}

export class ConcurrentCrawler {
    private readonly baseURL: string;
    private readonly pages: Record<string, ExtractedPageData>;
    private readonly limit: <T>(fn: () => Promise<T>) => Promise<T>;
    private readonly maxPages: number;
    private shouldStop: boolean;
    private readonly allTasks: Set<Promise<void>>;
    private abortController: AbortController;
    private readonly toCrawl: string[];

    constructor(
        baseURL: string,
        maxConcurrency: number = 5,
        maxPages: number = 50
    ) {
        this.baseURL = baseURL;
        this.pages = {};
        this.limit = pLimit(maxConcurrency);
        this.maxPages = maxPages;
        this.shouldStop = false;
        this.allTasks = new Set();
        this.abortController = new AbortController();
        this.toCrawl = [];
    }

    private addPageVisit(
        normalizedURL: string,
        data: ExtractedPageData
    ): boolean {
        if (this.shouldStop) return false;

        if (this.pages[normalizedURL]) {
            // already crawled
            return false;
        }

        this.pages[normalizedURL] = data;

        if (Object.keys(this.pages).length >= this.maxPages) {
            console.log("⚠️ Reached maximum number of pages to crawl.");
            this.shouldStop = true;
            this.abortController.abort();
            return false;
        }

        return true;
    }

    private async getHTML(currentURL: string): Promise<string | undefined> {
        return this.limit(async () => {
            if (this.shouldStop) return;
            try {
                const res = await fetch(currentURL, {
                    headers: { "User-Agent": "BootCrawler/1.0" },
                    signal: this.abortController.signal,
                });
                if (res.status >= 400) {
                    console.error(`Error: HTTP ${res.status} for ${currentURL}`);
                    return;
                }
                const contentType = res.headers.get("content-type");
                if (!contentType || !contentType.includes("text/html")) {
                    console.error(
                        `Error: Non-HTML content-type (${contentType}) for ${currentURL}`
                    );
                    return;
                }
                return await res.text();
            } catch (err: any) {
                if (err.name === "AbortError") {
                    console.warn(`Fetch aborted for ${currentURL}`);
                } else {
                    console.error(`Error fetching ${currentURL}:`, err);
                }
                return;
            }
        });
    }

    private async crawlPage(): Promise<void> {
        let currentURL = '';
        if (this.toCrawl.length > 0) {
            const currentURLTemp = this.toCrawl.shift();
            if (!currentURLTemp) return;
            currentURL = currentURLTemp;
        }

        if (this.shouldStop) return;

        const base = new URL(this.baseURL);
        let current: URL;
        try {
            current = new URL(currentURL);
        } catch {
            return;
        }

        if (current.hostname !== base.hostname) return;

        const normalized = normalizeURL(current.href);
        const html = await this.getHTML(current.href);
        if (!html) return;

        const data = extractPageData(html, current.href);
        if (!this.addPageVisit(normalized, data)) return;

        console.log(`🌐 Crawled: ${current.href}`);

        for (const url of data.outgoing_links) {
            if (this.shouldStop) break;
            //this.crawlPage(url)
            this.schedule(url);
        }
    }

    private schedule(url: string) {
        // const tracked = promise.finally(() => this.allTasks.delete(tracked));
        // this.allTasks.add(tracked);
        this.toCrawl.push(url);
    }

    public async crawl(): Promise<Record<string, ExtractedPageData>> {
        this.schedule(this.baseURL);

        do {
            await this.crawlPage()
        } while (this.toCrawl.length > 0);

        // while (this.allTasks.size > 0) {
        //     console.log("Active tasks:", this.allTasks.size);
        //     await Promise.race(this.allTasks);
        // }
        // console.log(this.pages); // ✅ will now run

        return this.pages;
    }
}

export async function crawlSiteAsync(
    baseURL: string,
    maxConcurrency: number,
    maxPages: number
): Promise<Record<string, ExtractedPageData>> {
    const crawler = new ConcurrentCrawler(baseURL, maxConcurrency, maxPages);
    return await crawler.crawl();
}