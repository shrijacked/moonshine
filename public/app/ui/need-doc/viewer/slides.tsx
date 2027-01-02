/* A PowerPoint: the slides one under the other, each drawn when it comes near into a closed frame of its own; thumbnails, zoom. */
import { type RefObject, useEffect, useRef, useState } from "react";
import { bytesOf } from "../bytes.ts";
import { closedFrame, paintFirst, pptxLib, tame } from "../office-safe.ts";
import type { Disposable, PptxLib, PptxPres } from "../types.ts";
import type { Drawn } from "./body.tsx";
import { Bar, Busy, numbers, Thumb, useNear, usePaging, useZoom } from "./paged.tsx";
import { Loading } from "./parts.tsx";

type Read = {
  pres: PptxPres;
  /** draws slide n into the element, at its full size, scaled; gives the frame back */
  draw: (n: number, scale: number, into: HTMLElement) => HTMLIFrameElement;
  end: () => void;
};

async function readPptx(u: Uint8Array<ArrayBuffer>, go: (n: number) => void): Promise<Read> {
  const lib: PptxLib = await pptxLib(),
    pres = lib.buildPresentation(
      await lib.parseZipLazyMedia(
        u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength),
        lib.RECOMMENDED_ZIP_LIMITS
      ),
      { lazySlides: true }
    );
  if (!pres?.slides?.length || !(pres.width > 0) || !(pres.height > 0)) throw new Error("no slide");
  const media = new Map<string, string>(),
    charts = new Set<Disposable>(),
    handles = new Set<Disposable>(),
    options = {
      externalMedia: "block",
      pdfjs: false,
      mediaUrlCache: media,
      chartInstances: charts,
      onNavigate: (t: { slideIndex?: number } | null) => {
        if (t?.slideIndex != null) go(t.slideIndex + 1);
      }
    };
  const end = (d: Disposable) => {
    try {
      d.dispose();
    } catch {
      /* gone */
    }
  };
  return {
    pres,
    /* a slide is drawn by the reader, made harmless, then moved into its closed frame */
    draw(n, scale, into) {
      const slide = pres.slides[n - 1];
      lib.materializeSlideNodes?.(pres, slide);
      const made = lib.renderSlide(pres, slide, options);
      handles.add(made);
      tame(made.element);
      const frame = closedFrame(into, "ned-sli");
      frame.el.style.cssText = `width:${pres.width}px;height:${pres.height}px;transform:scale(${scale})`;
      frame.doc.body.appendChild(frame.doc.adoptNode(made.element));
      tame(frame.doc.body);
      return frame.el;
    },
    end() {
      for (const d of handles) end(d);
      for (const d of charts) end(d);
      for (const url of media.values()) if (/^blob:/.test(url)) URL.revokeObjectURL(url);
    }
  };
}

type SlideProps = { read: Read; n: number; zoom: number; root: RefObject<HTMLDivElement | null>; first: () => void };

function Slide({ read, n, zoom, root, first }: SlideProps) {
  const el = useRef<HTMLDivElement>(null),
    near = useNear(el, root, "400px 0px"),
    frame = useRef<HTMLIFrameElement | null>(null),
    [drawn, setDrawn] = useState<"1" | "0">(),
    at = useRef({ zoom, first });
  at.current = { zoom, first };
  useEffect(() => {
    const into = el.current;
    if (!near || !into) return;
    try {
      frame.current = read.draw(n, at.current.zoom, into);
      setDrawn("1");
    } catch {
      setDrawn("0");
    }
    if (n === 1) at.current.first();
    return () => {
      frame.current?.remove();
      frame.current = null;
    };
  }, [near, read, n]);
  useEffect(() => {
    if (frame.current) frame.current.style.transform = `scale(${zoom})`;
  }, [zoom]);
  return (
    <div
      ref={el}
      className="ned-page ned-slide"
      data-ned-page={n}
      data-rendered={drawn}
      style={{ width: read.pres.width * zoom, height: read.pres.height * zoom }}
    >
      {drawn === "0" ? <p className="ned-slerr">This slide could not be drawn.</p> : null}
    </div>
  );
}

const THUMB_W = 84;

function Small({ read, n, root }: { read: Read; n: number; root: RefObject<HTMLDivElement | null> }) {
  const el = useRef<HTMLSpanElement>(null),
    near = useNear(el, root, "200px"),
    scale = THUMB_W / read.pres.width;
  useEffect(() => {
    const into = el.current;
    if (!near || !into) return;
    try {
      const frame = read.draw(n, scale, into);
      return () => frame.remove();
    } catch {
      /* the grey place stays */
    }
  }, [near, read, n, scale]);
  return <span className="ned-sth" ref={el} style={{ width: THUMB_W, height: Math.round(read.pres.height * scale) }} />;
}

export function Slides({ id, file, place, ready, busy, fail }: Drawn & { busy?: string; fail: () => void }) {
  const [read, setRead] = useState<Read | null>(null),
    pages = useRef<HTMLDivElement>(null),
    strip = useRef<HTMLDivElement>(null),
    [thumbs, setThumbs] = useState(!!place.thumbs),
    count = read?.pres.slides.length ?? 0,
    zoom = useZoom(place, pages, read?.pres.width ?? 0, [0.1, 4]),
    paging = usePaging(place, pages, count),
    now = useRef({ go: paging.go, fail, busy });
  now.current = { go: paging.go, fail, busy };
  useEffect(() => {
    let stop = false,
      open: Read | null = null;
    (async () => {
      if (now.current.busy) await paintFirst();
      const bytes = bytesOf(id, file);
      if (!bytes) throw new Error("no bytes");
      open = await readPptx(bytes, n => now.current.go(n));
      if (stop) open.end();
      else setRead(open);
    })().catch(() => {
      if (!stop) now.current.fail();
    });
    return () => {
      stop = true;
      open?.end();
    };
  }, [id, file]);
  useEffect(() => {
    if (read && place.page && place.page > 1) now.current.go(place.page, false);
  }, [read, place]);
  return (
    <>
      <Bar
        word="Slide"
        arrows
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
      />
      <div className="ned-pdfm">
        <div className="ned-ths ned-sths" ref={strip} hidden={!thumbs}>
          {read && thumbs
            ? numbers(count).map(n => (
                <Thumb key={n} n={n} on={paging.page === n} label={`Slide ${n}`} go={() => paging.go(n)}>
                  <Small read={read} n={n} root={strip} />
                </Thumb>
              ))
            : null}
        </div>
        {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the keyboard scrolls the slides */}
        <div className="ned-pages ned-slides" tabIndex={0} ref={pages} onScroll={paging.onScroll}>
          {read ? (
            numbers(count).map(n => (
              <Slide key={n} read={read} n={n} zoom={zoom.zoom} root={pages} first={() => ready()} />
            ))
          ) : (
            <>
              <Loading />
              {busy ? <Busy name={busy} /> : null}
            </>
          )}
        </div>
      </div>
    </>
  );
}
