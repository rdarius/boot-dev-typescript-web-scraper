import {crawlSiteAsync, ExtractedPageData} from "./crawl";
import {writeCSVReport} from "./report";


async function main() {
    const args = process.argv.slice(2);

    if (args.length < 1) {
        console.error("Usage: npm run start <URL> <maxConcurrency> <maxPages>");
        process.exit(1);
    }
    if (args.length > 3) {
        console.error("Error: Too many arguments.");
        process.exit(1);
    }

    const baseURL = args[0];
    const maxConcurrency = args[1] ? parseInt(args[1]) : 3;
    const maxPages = args[2] ? parseInt(args[2]) : 50;

    console.log(`🚀 Starting crawl at ${baseURL} (concurrency=${maxConcurrency}, maxPages=${maxPages})`);

    let pageData: Record<string, ExtractedPageData> = {};
    writeCSVReport(pageData, "report.csv");

    try {
        pageData = await crawlSiteAsync(baseURL, maxConcurrency, maxPages);
        // console.log(pageData);
    } catch (err) {
        console.error("❌ Crawler failed:", err);
    } finally {
        try {
            if (Object.keys(pageData).length > 0) {
                writeCSVReport(pageData, "report.csv");
            } else {
                console.warn("⚠️ No pages crawled, skipping report generation.");
            }
        } catch (err) {
            console.error("❌ Failed to write report:", err);
        }
    }
}

main().finally();