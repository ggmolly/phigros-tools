import { Link, useLoaderData, useNavigate } from "@tanstack/react-router";
import { Autocomplete, AutocompleteNote, AutocompleteOption } from "judgeline";
import { useEffect, useRef, useState } from "react";
import type { Docs } from "../docs";
import type { Span } from "../mods";
import { DOCS_NAME } from "../seo";
import { ToTab } from "./links";
import { Section } from "./primitives";
import { ReleaseContents } from "./releases";

const SHOWN = 40;

// exact-case prefix matches first, then any-case prefix, then the rest
function search(docs: Docs, query: string) {
  const typed = query.trim();
  if (!typed) return [];
  const q = typed.toLowerCase();
  const rank = (name: string) =>
    name.startsWith(typed) ? 0 : name.toLowerCase().startsWith(q) ? 1 : 2;
  return docs.symbols
    .filter((symbol) => symbol.name.toLowerCase().includes(q))
    .sort((a, b) => rank(a.name) - rank(b.name))
    .slice(0, SHOWN);
}

export function DocsSearch({ className }: { className?: string }) {
  const docs = useLoaderData({ from: "/docs" });
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const focus = (event: KeyboardEvent) => {
      if (event.key !== "/" || (event.target as HTMLElement).closest("input, textarea")) return;
      event.preventDefault();
      box.current!.focus();
    };
    addEventListener("keydown", focus);
    return () => removeEventListener("keydown", focus);
  }, []);
  const titles = new Map(
    docs.groups.flatMap((group) => group.pages.map((page) => [page.slug, page.title])),
  );
  return (
    <Autocomplete
      ref={box}
      type="search"
      className={className}
      placeholder="Search the API"
      aria-label="Search the API"
      value={query}
      onValueChange={setQuery}
      onPick={(picked) => {
        setQuery("");
        const [page, hash] = picked.split("#");
        void navigate({ to: "/docs/$", params: { _splat: page }, hash });
      }}
    >
      {search(docs, query).map(({ page, anchor, name }) => (
        <AutocompleteOption key={`${name} ${page}`} value={`${page}#${anchor}`}>
          <code className="wrap-anywhere font-mono text-sm">{name}</code>
          <AutocompleteNote>{titles.get(page)}</AutocompleteNote>
        </AutocompleteOption>
      ))}
    </Autocomplete>
  );
}

export function DocsNav({ path, sections }: { path: string; sections: Span[][] }) {
  const docs = useLoaderData({ from: "/docs" });
  return (
    <Section>
      <nav aria-label="Docs" className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <Link to="/docs" className="text-2xl hover:text-glow">
          {DOCS_NAME}
        </Link>
        <DocsSearch />
        {docs.groups.map((group) => (
          <section key={group.title}>
            <h2 className="mb-1 text-dim">{group.title}</h2>
            <ul>
              {group.pages.map((page) => (
                <li key={page.slug}>
                  <ToTab
                    to="/docs/$"
                    params={{ _splat: page.slug }}
                    activeOptions={{ exact: true }}
                    className="mx-1 my-0 min-h-8 justify-items-start whitespace-normal px-3 text-base current:text-base! pointer-coarse:min-h-10"
                  >
                    {page.title}
                  </ToTab>
                  {page.slug === path && sections.length > 1 && (
                    <div className="ms-4 mt-1.5 mb-2 text-sm">
                      <ReleaseContents sections={sections} label={`${page.title}, its sections`} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </nav>
    </Section>
  );
}
