import { describe, expect, it } from "vitest";
import { CATALOGUE, ELSEWHERE, settingIds } from "./catalogue";
import { findSettings } from "./search";

/** What a search finds, from the top down. */
const found = (query: string) => findSettings(query).flatMap((group) => [...group.settings, ...group.pages]);

describe("the search box in Settings", () => {
  it("finds every setting by its name, before any other", () => {
    const first = Object.fromEntries(settingIds().map((id) => [id, found(CATALOGUE[id].name)[0]]));
    expect(first).toEqual(Object.fromEntries(settingIds().map((id) => [id, id])));
  });

  it("finds what isn't in Settings too, and says which page it's on", () => {
    for (const [id, { name }] of Object.entries(ELSEWHERE)) expect(found(name), name).toContain(id);
    expect(findSettings("seating rules")).toMatchObject([{ title: "On other pages", settings: [], pages: ["rules"] }]);
    expect(found("template")).toEqual(["import"]);
    expect(found("rename class")[0]).toBe("details");
    expect(found("stopwatch")).toEqual(["tools"]);
  });

  it("knows other words for a setting, and its choices", () => {
    expect(found("dark")).toEqual(["look"]);
    expect(found("bigger")).toEqual(["textSize", "noteSize"]);
    expect(found("excel")[0]).toBe("export");
    expect(found("symbols")).toEqual(["scale"]);
    expect(found("150")).toEqual(["textSize"]);
    expect(found("my name")).toEqual(["teacher"]);
  });

  it("finds a word by its start, whatever the capitals, and a whole word first", () => {
    expect(found("PIN")[0]).toBe("pin");
    expect(found("Priv")[0]).toBe("privacy");
    expect(found("sen")[0]).toBe("popFlags");
    expect(found("sen")).toContain("send");
  });

  it("takes one or more of a thing for the same word", () => {
    expect(found("pins")[0]).toBe("pin");
    expect(found("topic")).toEqual(["topics"]);
  });

  it("needs every word, unless no setting has them all", () => {
    expect(found("text size notes")).toEqual(["noteSize"]);
    expect(found("text size on the board")[0]).toBe("textSize");
  });

  it("looks past the words that don't say which setting is meant", () => {
    expect(found("How do I change the text size?")).toEqual(found("text size"));
    expect(found("add a topic")).toEqual(["topics"]);
    expect(found("add")).toContain("students");
  });

  it("puts settings in their sections, the best one's first", () => {
    expect(findSettings("text size").map((group) => [group.title, group.settings])).toEqual([
      ["Screen", ["textSize"]],
      ["Notes", ["noteSize"]],
    ]);
  });

  it("finds nothing for nothing, or for what isn't there", () => {
    expect(findSettings("")).toEqual([]);
    expect(findSettings("  ?")).toEqual([]);
    expect(findSettings("xyzzy")).toEqual([]);
  });

  it("leaves out what only the installed app has", () => {
    expect(settingIds()).not.toContain("updates");
    expect(found("updates")).toEqual([]);
  });
});
