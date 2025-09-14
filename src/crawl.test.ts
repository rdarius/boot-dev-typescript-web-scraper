import { expect, test } from 'vitest'
import {
    extractPageData,
    getFirstParagraphFromHTML,
    getH1FromHTML,
    getImagesFromHTML,
    getURLsFromHTML,
    normalizeURL
} from "./crawl";

test('adds 1 + 2 to equal 3', () => {
    expect(normalizeURL('https://rdarius.com/')).toBe('rdarius.com');
    expect(normalizeURL('http://rdarius.com/')).toBe('rdarius.com');
    expect(normalizeURL('https://rdarius.com/some/web/')).toBe('rdarius.com/some/web');
    expect(normalizeURL('http://rdarius.com/some/web/')).toBe('rdarius.com/some/web');
    expect(normalizeURL('https://rdarius.com/?id=1')).toBe('rdarius.com/?id=1');
    expect(normalizeURL('https://rdarius.com/some-page?id=1')).toBe('rdarius.com/some-page?id=1');
    expect(normalizeURL('https://rdarius.com/some-page/?id=1')).toBe('rdarius.com/some-page?id=1');
    expect(normalizeURL('https://rdarius.com/some/web/#some-comment')).toBe('rdarius.com/some/web');
    expect(normalizeURL('https://rdarius.com/some-page?id=1#some-comment')).toBe('rdarius.com/some-page?id=1');
})

test("getH1FromHTML basic", () => {
    const inputBody = `<html><body><h1>Test Title</h1></body></html>`;
    const actual = getH1FromHTML(inputBody);
    const expected = "Test Title";
    expect(actual).toEqual(expected);
});

test("getFirstParagraphFromHTML main priority", () => {
    const inputBody = `
    <html><body>
      <p>Outside paragraph.</p>
      <main>
        <p>Main paragraph.</p>
      </main>
    </body></html>
  `;
    const actual = getFirstParagraphFromHTML(inputBody);
    const expected = "Main paragraph.";
    expect(actual).toEqual(expected);
});

test("getURLsFromHTML absolute", () => {
    const inputURL = "https://blog.boot.dev";
    const inputBody = `<html><body><a href="https://blog.boot.dev"><span>Boot.dev</span></a></body></html>`;

    const actual = getURLsFromHTML(inputBody, inputURL);
    const expected = ["https://blog.boot.dev"];

    expect(actual).toEqual(expected);
});

test("getURLsFromHTML relative", () => {
    const inputURL = "https://blog.boot.dev";
    const inputBody = `<html><body><a href="/posts"><span>Boot.dev</span></a></body></html>`;

    const actual = getURLsFromHTML(inputBody, inputURL);
    const expected = ["https://blog.boot.dev/posts"];

    expect(actual).toEqual(expected);
});

test("getImagesFromHTML absolute", () => {
    const inputURL = "https://blog.boot.dev";
    const inputBody = `<html><body><img src="https://blog.boot.dev/logo.png" alt="Logo"></body></html>`;

    const actual = getImagesFromHTML(inputBody, inputURL);
    const expected = ["https://blog.boot.dev/logo.png"];

    expect(actual).toEqual(expected);
});

test("getImagesFromHTML relative", () => {
    const inputURL = "https://blog.boot.dev";
    const inputBody = `<html><body><img src="/logo.png" alt="Logo"></body></html>`;

    const actual = getImagesFromHTML(inputBody, inputURL);
    const expected = ["https://blog.boot.dev/logo.png"];

    expect(actual).toEqual(expected);
});

test("extractPageData basic", () => {
    const inputURL = "https://blog.boot.dev";
    const inputBody = `
    <html><body>
      <h1>Test Title</h1>
      <p>This is the first paragraph.</p>
      <a href="/link1">Link 1</a>
      <img src="/image1.jpg" alt="Image 1">
    </body></html>
  `;

    const actual = extractPageData(inputBody, inputURL);
    const expected = {
        url: "https://blog.boot.dev",
        h1: "Test Title",
        first_paragraph: "This is the first paragraph.",
        outgoing_links: ["https://blog.boot.dev/link1"],
        image_urls: ["https://blog.boot.dev/image1.jpg"],
    };

    expect(actual).toEqual(expected);
});

test("extractPageData with multiple links and images", () => {
    const inputURL = "https://example.com";
    const inputBody = `
    <html><body>
      <h1>Another Title</h1>
      <main><p>Main content paragraph.</p></main>
      <a href="https://example.com/about">About</a>
      <a href="/contact">Contact</a>
      <img src="https://example.com/img/logo.png">
      <img src="/banner.png">
    </body></html>
  `;

    const actual = extractPageData(inputBody, inputURL);
    const expected = {
        url: "https://example.com",
        h1: "Another Title",
        first_paragraph: "Main content paragraph.",
        outgoing_links: [
            "https://example.com/about",
            "https://example.com/contact",
        ],
        image_urls: [
            "https://example.com/img/logo.png",
            "https://example.com/banner.png",
        ],
    };

    expect(actual).toEqual(expected);
});

test("extractPageData empty elements", () => {
    const inputURL = "https://empty.org";
    const inputBody = `<html><body><div>No useful content</div></body></html>`;

    const actual = extractPageData(inputBody, inputURL);
    const expected = {
        url: "https://empty.org",
        h1: "",
        first_paragraph: "",
        outgoing_links: [],
        image_urls: [],
    };

    expect(actual).toEqual(expected);
});