import { ComponentType, ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import { useSubPage } from "../../store/subPage";
import ExportView from "../ExportView";
import Icon from "../Icon";
import { openShortcuts } from "../ShortcutsDialog";
import BehaviourButtons from "./BehaviourButtons";
import CognitiveLevelsEditor from "./CognitiveLevelsEditor";
import ElsewhereRow from "./ElsewhereRow";
import MonthLook from "./MonthLook";
import { CONTROL } from "./Row";
import { SettingCard } from "./SettingRow";
import TermDates from "./TermDates";
import TopicBankEditor from "./TopicBankEditor";
import { CATALOGUE, SECTIONS, SectionId, SettingId, sectionOf, settingIds } from "./catalogue";
import SettingRows from "./rows";
import { findSettings } from "./search";
import { closePage, search, showSection, useSettingsPage } from "./state";

/** The settings that are a page of their own. */
const PAGES: Partial<Record<SettingId, ComponentType>> = {
  behaviours: BehaviourButtons,
  topics: TopicBankEditor,
  levels: CognitiveLevelsEditor,
  export: ExportView,
  terms: TermDates,
};

/** Settings: a list of sections with a search box above it, and beside it the rows of one section, or what was found. */
export default function SettingsView() {
  const { open, from } = useSettingsPage();
  useSubPage(open && CATALOGUE[open].name, closePage, undefined, from?.name);
  const Page = open && PAGES[open];
  return Page ? <Page /> : <SettingsList />;
}

function SettingsList() {
  const { section, query, at } = useSettingsPage();
  const isSearch = query.trim() !== "";
  const box = useRef<HTMLInputElement>(null);
  const side = useRef<HTMLElement>(null);
  const rows = useRef<HTMLDivElement>(null);

  // Ready to type in, where that doesn't bring up a keyboard on the screen.
  useEffect(() => {
    if (!at && matchMedia("(pointer: fine)").matches) box.current?.focus();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    rows.current!.scrollTop = 0;
  }, [section, query]);

  // On a narrow window the sections are one row that scrolls sideways.
  useEffect(() => {
    side.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [section]);

  return (
    <div className="settings-view">
      <div className="settings-page">
        <div className="settings-side">
          <label className="settings-search">
            <Icon name="search" size={20} />
            <input
              ref={box}
              type="search"
              placeholder="Find a setting"
              aria-label="Find a setting"
              autoComplete="off"
              spellCheck={false}
              value={query}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && query) {
                  e.preventDefault();
                  search("");
                }
                if (e.key === "Enter" && isSearch) {
                  e.preventDefault(); // Or it would press the button that it goes to.
                  rows.current?.querySelector<HTMLElement>(CONTROL)?.focus();
                }
              }}
            />
          </label>
          <nav ref={side} className="settings-sections" aria-label="Settings">
            {SECTIONS.map((s) => {
              const isOn = !isSearch && s.id === section;
              return (
                <button key={s.id} className={isOn ? "on" : ""} aria-current={isOn ? "page" : undefined} onClick={() => showSection(s.id)}>
                  <Icon name={s.icon} size={20} /> {s.name}
                </button>
              );
            })}
          </nav>
          <button className="text small settings-keys" onClick={openShortcuts}>
            <Icon name="keyboard" size={20} /> Shortcuts <kbd>F1</kbd>
          </button>
        </div>
        <div ref={rows} className="settings-rows">
          {isSearch ? <FoundRows query={query.trim()} /> : <SectionRows section={section} />}
        </div>
      </div>
    </div>
  );
}

function SectionRows({ section }: { section: SectionId }) {
  const { name, says } = sectionOf(section);
  const ids = settingIds().filter((id) => CATALOGUE[id].in === section);
  const boxes = [...new Set(ids.map((id) => CATALOGUE[id].box))];
  const cards: ReactNode = boxes.map((box) => (
    <SettingCard key={box}>
      <SettingRows ids={ids.filter((id) => CATALOGUE[id].box === box)} />
    </SettingCard>
  ));
  return (
    <div className="set-page">
      <div className="settings-title">
        <h2>{name}</h2>
        {says && (
          <span>
            <Icon name="desktop_windows" size={18} /> {says}
          </span>
        )}
      </div>
      {section === "timetable" ? (
        <div className="tt-settings">
          <div>{cards}</div>
          <MonthLook />
        </div>
      ) : (
        cards
      )}
    </div>
  );
}

function FoundRows({ query }: { query: string }) {
  const found = findSettings(query);
  return (
    <div className="set-page">
      {found.map(({ title, settings, pages }) => (
        <section key={title} className="settings-found">
          <h2>{title}</h2>
          <SettingCard>
            <SettingRows ids={settings} />
            {pages.map((id) => (
              <ElsewhereRow key={id} id={id} />
            ))}
          </SettingCard>
        </section>
      ))}
      <p role="status">{found.length === 0 && `Nothing matches “${query}”. Try a shorter word, such as PIN or dark.`}</p>
    </div>
  );
}
