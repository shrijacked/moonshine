/* A PDF: pages drawn on canvases as they come near, thumbnails, page n of m, zoom, fit width, find. */
import { type RefObject, useEffect, useRef, useState } from "react";
import { Icon } from "../../../_kit/react/kit.tsx";
import { bytesOf } from "../bytes.ts";
import { REDUCED } from "../html.ts";
import { pdfLib } from "../office-safe.ts";
import type { PdfDoc, PdfLib, PdfTextBox, ViewItem } from "../types.ts";
import type { Drawn } from "./body.tsx";
import { Bar, numbers, Thumb, useNear, usePaging, useZoom } from "./paged.tsx";
import { Download, Loading, Panel, Tool } from "./parts.tsx";

type Read = { lib: PdfLib; doc: PdfDoc; w: number; h: number };
type Hit9 = PdfTextBox & { page: number };

const ratio = () => Math.min(window.devicePixelRatio || 1, 2);

/** draws one page at a scale into the canvas; the old drawing stays until the new one is whole */
function usePainted(canvas: RefObject<HTMLCanvasElement | null>, doc: PdfDoc, n: number, scale: number, on: boolean) {
  const [painted, setPainted] = useState(false);
  useEffect(() => {
    if (!on) return;
    let stop = false,
      task: { cancel(): void } | null = null;
    (async () => {
      const page = await doc.getPage(n);
      if (stop) return;
      const viewport = page.getViewport({ scale: scale * ratio() }),
        next = document.createElement("canvas");
      next.width = Math.round(viewport.width);
      next.height = Math.round(viewport.height);
      const render = page.render({ canvas: next, viewport });
      task = render;
      await render.promise;
      const el = canvas.current;
      if (stop || !el) return;
      el.width = next.width;
      el.height = next.height;
      el.getContext("2d")?.drawImage(next, 0, 0);
      setPainted(true);
    })().catch(e => {
      if (!(e instanceof Error && e.name === "RenderingCancelledException")) console.error(e);
    });
    return () => {
      stop = true;
      task?.cancel();
    };
  }, [canvas, doc, n, scale, on]);
  return painted;
}

type PageProps = {
  read: Read;
  n: number;
  zoom: number;
  root: RefObject<HTMLDivElement | null>;
  hits: Hit9[];
  current: Hit9 | null;
  first: () => void;
};

function Page({ read, n, zoom, root, hits, current, first }: PageProps) {
  const el = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    near = useNear(el, root, "500px 0px"),
    painted = usePainted(canvas, read.doc, n, zoom, near),
    said = useRef(first);
  useEffect(() => {
    if (painted && n === 1) said.current();
  }, [painted, n]);
  return (
    <div
      ref={el}
      className="ned-page"
      data-ned-page={n}
      data-rendered={painted ? "1" : undefined}
      style={{ width: read.w * zoom, height: read.h * zoom }}
    >
      <canvas ref={canvas} className="cv" />
      {hits.map((h, i) => (
        <i
          // oxlint-disable-next-line react/no-array-index-key -- the matches of one search, in the order of the text
          key={i}
          className={`ned-hit ${h === current ? "cur" : ""}`}
          style={{ left: `${h.l * 100}%`, top: `${h.t * 100}%`, width: `${h.w * 100}%`, height: `${h.h * 100}%` }}
        />
      ))}
    </div>
  );
}

function Small({ read, n, root }: { read: Read; n: number; root: RefObject<HTMLDivElement | null> }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    near = useNear(canvas, root, "200px");
  usePainted(canvas, read.doc, n, 96 / read.w, near);
  return <canvas ref={canvas} style={{ aspectRatio: `${read.w}/${read.h}` }} />;
}

async function textOf({ lib, doc }: Read, n: number): Promise<PdfTextBox[]> {
  const page = await doc.getPage(n),
    content = await page.getTextContent(),
    view = page.getViewport({ scale: 1 });
  return content.items.flatMap(it => {
    if (!("str" in it) || !it.str) return [];
    const t = lib.transform(view.transform, it.transform);
    return {
      s: it.str,
      l: t[4] / view.width,
      t: (t[5] - it.height) / view.height,
      w: it.width / view.width,
      h: it.height / view.height
    };
  });
}

/* find: every page's text is read once; a match is a mark over the piece of text that holds it */
function useFind(read: Read | null) {
  const [query, setQuery] = useState(""),
    [found, setFound] = useState<{ q: string; hits: Hit9[] } | null>(null),
    [at, setAt] = useState(0),
    texts = useRef(new Map<number, PdfTextBox[]>()),
    q = query.trim().toLowerCase();
  useEffect(() => {
    setFound(null);
    setAt(0);
    if (!q || !read) return;
    let stop = false;
    const later = setTimeout(async () => {
      const hits: Hit9[] = [];
      for (let n = 1; n <= read.doc.numPages && !stop; n++) {
        let text = texts.current.get(n);
        if (!text) {
          text = await textOf(read, n);
          texts.current.set(n, text);
        }
        for (const box of text) if (box.s.toLowerCase().includes(q)) hits.push({ ...box, page: n });
      }
      if (!stop) setFound({ q, hits });
    }, 200);
    return () => {
      stop = true;
      clearTimeout(later);
    };
  }, [q, read]);
  const hits = found?.q === q ? found.hits : [];
  return {
    query,
    setQuery,
    hits,
    current: hits[at] ?? null,
    said: !q ? "" : found?.q !== q ? "…" : hits.length ? `${at + 1} of ${hits.length}` : "No match",
    step: (dir: number) => hits.length && setAt((at + dir + hits.length) % hits.length)
  };
}

export function Pdf({ id, file, place, ready, item }: Drawn & { item: ViewItem }) {
  const [read, setRead] = useState<Read | "fail" | null>(null),
    pages = useRef<HTMLDivElement>(null),
    strip = useRef<HTMLDivElement>(null),
    [thumbs, setThumbs] = useState(!!place.thumbs),
    open = read && read !== "fail" ? read : null,
    count = open?.doc.numPages ?? 0,
    zoom = useZoom(place, pages, open?.w ?? 0, [0.2, 4]),
    paging = usePaging(place, pages, count),
    find = useFind(open),
    said = useRef(ready),
    back = useRef(paging.go);
  back.current = paging.go;
  useEffect(() => {
    let stop = false,
      doc: PdfDoc | null = null;
    (async () => {
      const lib = await pdfLib();
      doc = await lib.openPdf(new Uint8Array(bytesOf(id, file) || []));
      const view = (await doc.getPage(1)).getViewport({ scale: 1 });
      if (stop) return void doc.loadingTask.destroy();
      setRead({ lib, doc, w: view.width, h: view.height });
    })().catch(() => {
      if (stop) return;
      setRead("fail");
      said.current(true);
    });
    return () => {
      stop = true;
      doc?.loadingTask.destroy();
    };
  }, [id, file]);
  useEffect(() => {
    if (open && place.page && place.page > 1) back.current(place.page, false);
  }, [open, place]);
  useEffect(() => {
    const hit = find.current,
      box = pages.current,
      el = hit && box?.querySelector<HTMLElement>(`[data-ned-page="${hit.page}"]`);
    if (!hit || !box || !el) return;
    const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    box.scrollTo({
      top: top + hit.t * el.offsetHeight - box.clientHeight / 3,
      behavior: REDUCED() ? "auto" : "smooth"
    });
  }, [find.current]);
  if (read === "fail")
    return (
      <Panel item={item} line="This PDF could not be opened. Download it to read it elsewhere.">
        <Download id={id} item={item} />
      </Panel>
    );
  return (
    <>
      <Bar
        word="Page"
        count={count}
        zoom={zoom}
        paging={paging}
        thumbs={{
          on: thumbs,
          flip: () => {
            place.thumbs = !thumbs;
            setThumbs(!thumbs);
          }
        }}
      >
        <span className="ned-fd">
          <Icon name="search" size={13} />
          <input
            className="ned-fi2"
            data-find=""
            placeholder="Find in the text"
            aria-label="Find in the text"
            value={find.query}
            onChange={e => find.setQuery(e.target.value)}
            onKeyDown={e => {
              e.stopPropagation();
              if (e.key === "Enter") find.step(e.shiftKey ? -1 : 1);
              if (e.key === "Escape") {
                find.setQuery("");
                e.currentTarget.blur();
              }
            }}
          />
          <b className="ned-fc">{find.said}</b>
          <Tool label="Previous match" icon="chevron-up" className="ned-ib sm" onClick={() => find.step(-1)} />
          <Tool label="Next match" icon="chevron-down" className="ned-ib sm" onClick={() => find.step(1)} />
        </span>
      </Bar>
      <div className="ned-pdfm">
        <div className="ned-ths" ref={strip} hidden={!thumbs}>
          {open && thumbs
            ? numbers(count).map(n => (
                <Thumb key={n} n={n} on={paging.page === n} label={`Page ${n}`} go={() => paging.go(n)}>
                  <Small read={open} n={n} root={strip} />
                </Thumb>
              ))
            : null}
        </div>
        {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the keyboard scrolls the pages */}
        <div className="ned-pages" tabIndex={0} ref={pages} onScroll={paging.onScroll}>
          {open ? (
            numbers(count).map(n => (
              <Page
                key={n}
                read={open}
                n={n}
                zoom={zoom.zoom}
                root={pages}
                hits={find.hits.filter(h => h.page === n)}
                current={find.current}
                first={() => said.current()}
              />
            ))
          ) : (
            <Loading />
          )}
        </div>
      </div>
    </>
  );
}
