import cheerio from "cheerio";
import fetch from "node-fetch";
import {
  allowedAudiobookBayOrigins,
  audiobookBayUrl,
} from "../constants";

import { AudiobookDetails } from "../interface/audiobookDetails";
import { generateMagnetUrl } from "./generateMagnetUrl";




const resolveAudiobookBayOrigin = (domain?: string): string => {
  if (!domain) {
    return audiobookBayUrl;
  }

  let url: URL;
  try {
    url = new URL(domain);
  } catch {
    throw new Error("Invalid AudiobookBay domain");
  }

  if (
    url.protocol !== "https:" ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    !allowedAudiobookBayOrigins.has(url.origin)
  ) {
    throw new Error("Invalid AudiobookBay domain");
  }

  return url.origin;
};

const getAudiobook = async (
  id: string,
  domain?: string
): Promise<AudiobookDetails> => {
  const origin = resolveAudiobookBayOrigin(domain);
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
    throw new Error("Invalid AudiobookBay ID");
  }

  const request = await fetch(
    `${origin}/audio-books/${encodeURIComponent(id)}/`
  );
  const results = await request.text();
  const $ = cheerio.load(results);

  // Title
  const title = $(".postTitle h1").text();

  // Category
  const category: string[] = [];
  $(".postInfo a").each((index, el) => {
    if ($(el).attr("rel") === "category tag") {
      category.push($(el).text());
    }
  });

  // Language
  const lang = $('.postInfo a span[itemprop="inLanguage"]').text();

  // Cover
  let cover: string = "";
  const coverUrl = $(".postContent")
    .find('img[itemprop="thumbnailUrl"]')
    .attr("src");

  if (coverUrl === "/images/default_cover.jpg") {
    cover = `${origin}${coverUrl}`;
  } else {
    cover = coverUrl ?? "";
  }

  const descEl = $(".desc");

  // Author/s
  const author = descEl.find('span[class="author"]').text();

  // Voice Actor Name
  const read = descEl.find('span[class="narrator"]').text();

  // Audio Sample in MP3
  let audioSample;
  if (results.search("<audio") !== -1) {
    audioSample = $(`audio`).attr("src");
  }

  // Format
  const format = descEl.find('span[class="format"]').text();

  // Bitrate
  const bitrate = descEl.find('span[class="bitrate"]').text();

  // Abridged
  const abridged = descEl.find('span[class="is_abridged"]').text();

  // Description
  const description = descEl.find("p:not(:first-child)").text();

  // Torrent Size
  const size = $(
    ".postContent table tr:nth-last-child(11) td:last-child"
  ).text();

  // Tracker, Torrent Hash
  const trackers: string[] = [];
  let hash: string = "";

  $(".postContent table tr").each((index, element) => {
    const tdFirst = $(element).find("td:first-child");
    const tdSecond = $(element).find("td:last-child");

    switch (tdFirst.text()) {
      case "Tracker:":
        trackers.push(tdSecond.text());
        break;

      case "Info Hash:":
        hash = tdSecond.text();
        break;
    }
  });

  // Related Audiobooks
  const related: {
    title: string;
    id: string;
  }[] = [];

  $(`#rsidebar ul li`).each((index, element) => {
    if ($(element).find("h2").text().includes("Related")) {
      $(element)
        .find("ul li")
        .each((_, relatedEl) => {
          const linkEl = $(relatedEl).find("a");

          const title = linkEl.text();

          let urlEl = linkEl.attr("href");

          if (urlEl) {
            related.push({
              title,
              id: urlEl.replace("/audio-books/", "").replace("/", ""),
            });
          }
        });
    }
  });


  return {
    title,
    categories: category,
    lang,
    cover,
    author,
    read,
    audioSample,
    specs: {
      format,
      bitrate,
    },
    abridged,
    description,
    torrent: {
      hash,
      trackers,
      size,
      magnetUrl: generateMagnetUrl(hash, title, trackers),
    },
    related,
  } as AudiobookDetails;
};

export { getAudiobook };
