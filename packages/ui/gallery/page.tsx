import { useEffect, useRef, useState } from "react";
import icon from "../../../public/favicon.svg";
import { FieldLabel, Input, Setting, Switch } from "../src";
import { startOf } from "./controls";
import { ExampleBox, Preview } from "./example";
import { GROUPS, type PageData, pages, title } from "./pages";

function useHash() {
  const [hash, setHash] = useState(location.hash.slice(1));
  useEffect(() => {
    const follow = () => {
      setHash(location.hash.slice(1));
      scrollTo(0, 0);
    };
    addEventListener("hashchange", follow);
    return () => removeEventListener("hashchange", follow);
  }, []);
  return hash;
}

const LINK =
  "hover:text-glow focus-visible:outline-2 focus-visible:outline-glow focus-visible:outline-offset-2";

function Menu({ shown, open }: { shown: PageData[]; open?: string }) {
  return (
    <nav aria-label="Components" className="grid gap-5">
      {GROUPS.map((group) => {
        const links = shown.filter((page) => page.group === group);
        return (
          links.length > 0 && (
            <div key={group}>
              <h2 className="px-4 text-dim text-sm">{title(group)}</h2>
              <ul>
                {links.map((page) => (
                  <li key={page.id} className="px-2">
                    <a
                      href={`#${page.id}`}
                      aria-current={page.id === open ? "page" : undefined}
                      className="plate block px-4 py-1 plate-clear hover:not-current:text-glow current:plate-white current:text-ink"
                    >
                      {page.title}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )
        );
      })}
    </nav>
  );
}

function Home({ shown, rtl }: { shown: PageData[]; rtl: boolean }) {
  return (
    <div className="grid grid-cols-1 gap-x-6 gap-y-8 md:grid-cols-2 2xl:grid-cols-3">
      {shown.map((page) => (
        <article key={page.id} className="group relative min-w-0">
          <div inert>
            <Preview
              code={page.examples[0]?.code ?? ""}
              values={startOf(page.controls)}
              rtl={rtl}
              className="h-80"
            />
          </div>
          <h2 className="mt-2 text-xl">
            <a href={`#${page.id}`} className={`${LINK} after:absolute after:inset-0`}>
              {page.title}
            </a>
          </h2>
          <p className="text-dim">{page.about}</p>
        </article>
      ))}
    </div>
  );
}

const FOOTER_LINK = `py-1 underline underline-offset-4 ${LINK}`;

export function Page() {
  const hash = useHash();
  const [search, setSearch] = useState("");
  const [rtl, setRtl] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const open = pages.find((page) => page.id === hash);
  const markdown = open && `/${open.id}.md`;
  const shown = pages.filter((page) =>
    `${page.title} ${page.group}`.toLowerCase().includes(search.trim().toLowerCase()),
  );
  useEffect(() => {
    if (hash) heading.current?.focus({ preventScroll: true });
  }, [hash]);
  return (
    <div className="lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <header className="flex flex-col gap-5 p-4 lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto lg:bg-black/30 lg:px-2 lg:py-6">
        <link rel="icon" href={icon} type="image/svg+xml" />
        <a href="#all" className={`flex items-center gap-2 px-4 text-2xl ${LINK}`}>
          <img src={icon} alt="" className="size-9" />
          Judgeline
        </a>
        <div className="grid gap-3 px-3">
          <Input
            type="search"
            aria-label="Search a component"
            placeholder="Search a component"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          <Setting className="justify-between">
            <FieldLabel className="text-base">Right to left</FieldLabel>
            <Switch checked={rtl} onChange={(event) => setRtl(event.currentTarget.checked)} />
          </Setting>
        </div>
        <div className="max-lg:hidden">
          <Menu shown={shown} open={open?.id} />
        </div>
      </header>
      <div className="flex min-h-dvh min-w-0 flex-col">
        <main className="flex-1 p-4 pb-20 sm:p-8 sm:pb-20">
          {open && (
            <a href="#all" className={`mb-3 inline-block text-dim lg:hidden ${LINK}`}>
              All components
            </a>
          )}
          <h1 ref={heading} tabIndex={-1} className="text-4xl outline-none">
            {open?.title ?? "Components"}
          </h1>
          <p className="mt-1 mb-8 text-dim text-lg">
            {open?.about ?? `${shown.length} components, each with a sandbox and examples to edit.`}
          </p>
          {open ? (
            <div key={open.id} className="grid max-w-5xl grid-cols-1 gap-12">
              {open.examples.map((example, index) => (
                <ExampleBox
                  key={example.name}
                  {...example}
                  controls={index ? undefined : open.controls}
                  rtl={rtl}
                />
              ))}
            </div>
          ) : (
            <Home shown={shown} rtl={rtl} />
          )}
        </main>
        <footer className="flex flex-wrap items-center gap-x-6 gap-y-1 border-line border-t px-4 py-5 text-dim text-sm sm:px-8">
          <span>For language models</span>
          {markdown && (
            <>
              <link rel="alternate" type="text/markdown" href={markdown} />
              <a href={markdown} className={FOOTER_LINK}>
                This page as Markdown
              </a>
            </>
          )}
          <a href="/llms.txt" className={FOOTER_LINK}>
            llms.txt
          </a>
          <a href="/llms-full.txt" className={FOOTER_LINK}>
            llms-full.txt
          </a>
        </footer>
      </div>
    </div>
  );
}
