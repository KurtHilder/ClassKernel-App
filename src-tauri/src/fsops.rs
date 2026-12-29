// The file operations behind the Tauri commands, kept free of Tauri so their
// tests run with a plain `rustc --test src-tauri/src/fsops.rs`.

use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;

pub fn err<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

/// Temp files from an interrupted write end with this; copies skip them.
pub const TEMP_SUFFIX: &str = ".tmp.classkernel";

/// In a backup that isn't complete: the files that couldn't be copied, one on
/// each line. The app looks for it by this name (src/lib/repo.ts).
pub const NOT_COPIED: &str = "not-copied.txt";

/// What Windows-1252 has at 0x80 to 0x9F; anywhere else it agrees with Unicode.
const WINDOWS_1252: [char; 32] = [
    '€', '\u{81}', '‚', 'ƒ', '„', '…', '†', '‡', 'ˆ', '‰', 'Š', '‹', 'Œ', '\u{8d}', 'Ž', '\u{8f}', //
    '\u{90}', '‘', '’', '“', '”', '•', '–', '—', '˜', '™', 'š', '›', 'œ', '\u{9d}', 'ž', 'Ÿ',
];

/// The text in a file. The app writes UTF-8, but Excel's ordinary "CSV" is in
/// Windows-1252, where a letter such as ë isn't valid UTF-8. So whatever isn't
/// UTF-8 is read as that, byte by byte: a damaged letter in a file of the app's
/// own then leaves the others as they are. The mark that Excel and Notepad can
/// put before UTF-8 isn't part of the text.
pub fn decode(mut bytes: Vec<u8>) -> String {
    if bytes.starts_with("\u{feff}".as_bytes()) {
        bytes.drain(..3);
    }
    let bytes = match String::from_utf8(bytes) {
        Ok(text) => return text,
        Err(e) => e.into_bytes(),
    };
    let mut text = String::with_capacity(bytes.len() + bytes.len() / 8);
    for chunk in bytes.utf8_chunks() {
        text.push_str(chunk.valid());
        text.extend(chunk.invalid().iter().map(|&b| match b {
            0x80..=0x9F => WINDOWS_1252[usize::from(b) - 0x80],
            _ => char::from(b),
        }));
    }
    text
}

static TEMP_COUNTER: AtomicU64 = AtomicU64::new(0);

/// Do something with a file, trying a few times: a virus scanner or sync client
/// briefly holding it makes Windows refuse, and a moment later it succeeds.
fn with_retry<T>(mut work: impl FnMut() -> io::Result<T>) -> io::Result<T> {
    let mut delay = 20;
    let mut attempt = 0;
    loop {
        match work() {
            Ok(done) => return Ok(done),
            Err(e) if attempt >= 4 => return Err(e),
            Err(_) => {
                std::thread::sleep(Duration::from_millis(delay));
                delay *= 2;
                attempt += 1;
            }
        }
    }
}

/// Whether the disk didn't take what was written: it is full, failing or gone.
/// Any other error on a flush only says that this drive can't be asked for one
/// (some network drives can't), and saves there have to go on working.
fn is_refused(e: &io::Error) -> bool {
    // The codes of Windows, or else ENOSPC and EDQUOT, and EIO.
    const FULL: &[i32] = if cfg!(windows) { &[39, 112, 1295] } else { &[28, 69, 122] };
    const FAILING: &[i32] = if cfg!(windows) { &[23, 27, 29, 88, 483, 596, 1117, 1127, 1392, 1393] } else { &[5] };
    // A stick pulled out, or a network folder that went away (it can say so in many ways).
    const GONE: &[i32] = if cfg!(windows) { &[21, 55, 59, 64, 121, 433, 788, 789, 1006, 1110, 1167, 1617] } else { &[] };
    e.raw_os_error().is_some_and(|code| [FULL, FAILING, GONE].iter().any(|codes| codes.contains(&code)))
}

/// Put `bytes` in `target`: written to a temp file beside it, which `flush`
/// has the disk itself store, and only then renamed over it. Without that
/// flush the rename can reach the disk seconds before the contents do, and a
/// power cut in between leaves a file that is empty or full of nothing.
///
/// Each temp name is unique, so even overlapping writes never share one. If
/// the rename keeps failing, the target is left as it was and the temp (the
/// new contents) stays on disk.
fn replace_file(target: &Path, bytes: &[u8], flush: impl Fn(&File) -> io::Result<()>) -> Result<(), String> {
    let name = target.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let n = TEMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    let tmp = target.with_file_name(format!("{name}.{}-{n}{TEMP_SUFFIX}", std::process::id()));
    let written = File::create(&tmp).and_then(|mut file| {
        file.write_all(bytes)?;
        flush(&file).or_else(|e| if is_refused(&e) { Err(e) } else { Ok(()) })
    });
    if let Err(e) = written {
        let _ = fs::remove_file(&tmp);
        return Err(err(e));
    }
    // (fs::rename already replaces an existing target on Windows.)
    with_retry(|| fs::rename(&tmp, target)).map_err(|e| format!("{}: {e}", target.display()))
}

/// Have the disk store the rename too, so a save that is done is still there
/// after a power cut. That's extra: the save has been made, so nothing here
/// fails it.
fn flush_rename(target: &Path) {
    // On Windows that comes with a flush of the renamed file, elsewhere with one of its folder.
    let renamed = with_retry(|| {
        if cfg!(windows) {
            File::options().write(true).open(target)
        } else {
            File::open(target.parent().unwrap_or(target))
        }
    });
    let _ = renamed.and_then(|file| file.sync_all());
}

/// Write via a temp file beside the target, then rename over it, so a sync
/// client never sees half a file, and a power cut leaves the new contents or
/// the old instead of a damaged file. Once this returns, it's the new ones.
/// (On a drive that can't flush, or only says it did, saves are as safe as
/// that drive makes them.)
///
/// With a `root`, the write is refused when that folder is missing, rather
/// than re-creating it: a cloud drive that has gone away must not come back
/// as a near-empty twin of the real data folder.
pub fn write_via_temp(path: &str, bytes: &[u8], root: Option<&str>) -> Result<(), String> {
    let target = PathBuf::from(path);
    if let Some(root) = root {
        if !Path::new(root).is_dir() {
            return Err(format!("The data folder isn't available: {root}"));
        }
    }
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(err)?;
    }
    replace_file(&target, bytes, File::sync_all)?;
    flush_rename(&target);
    Ok(())
}

/// Copy every file under `src` into each of `dests`, reading each file once.
/// Folders named in `skip` (at any depth) and temp files are left out, and
/// each dest can leave out more folder names of its own (the local copy has
/// no use for exports/). A crash never leaves a half-written copy. With `flush`
/// a power cut doesn't either: each file is on the disk before it gets its name,
/// and all of them are there once this returns.
///
/// A file or folder that can't be read (open in another program, say) doesn't
/// keep the others from being copied. Returns those, each with its path under
/// `src` and why. It does stop when `src` itself can't be read, or a dest
/// can't be written.
pub fn copy_tree(src: &Path, dests: &[(&Path, &[&str])], skip: &[&str], flush: bool) -> Result<Vec<(String, String)>, String> {
    let mut unread = Vec::new();
    // What the app needs is tried a few times. Not everything: a folder full of
    // what can't be read (Google's own documents, say) would take minutes.
    let read = |path: &Path| if is_data(&path.to_string_lossy()) { with_retry(|| fs::read(path)) } else { fs::read(path) };
    copy_entries(src, "", dests, &Copying { skip, flush, read: &read }, &mut unread)?;
    Ok(unread)
}

/// Whether a file has a data file's name (src/lib/dataFiles.ts has the rest of it).
fn is_data(path: &str) -> bool {
    let path = path.to_lowercase();
    path.ends_with(".csv") || path.ends_with(".md")
}

/// Whether a backup without this isn't complete: one of the app's own files,
/// or a folder (it ends with a slash), as those can be in it.
pub fn is_needed(rel: &str) -> bool {
    let is_hidden = rel.split('/').any(|part| part.starts_with('.') || part.starts_with("~$"));
    !is_hidden && !rel.starts_with("exports/") && (rel.ends_with('/') || is_data(rel))
}

/// How a tree is copied, the same for all of it.
struct Copying<'a> {
    skip: &'a [&'a str],
    flush: bool,
    read: &'a dyn Fn(&Path) -> io::Result<Vec<u8>>,
}

fn copy_entries(src: &Path, prefix: &str, dests: &[(&Path, &[&str])], how: &Copying, unread: &mut Vec<(String, String)>) -> Result<(), String> {
    let Copying { skip, flush, read } = *how;
    let entries = match with_retry(|| fs::read_dir(src)?.collect::<io::Result<Vec<_>>>()) {
        Ok(entries) => entries,
        Err(e) if prefix.is_empty() => return Err(format!("{}: {e}", src.display())),
        Err(e) => {
            unread.push((prefix.to_string(), err(e)));
            return Ok(());
        }
    };
    for (dest, _) in dests {
        fs::create_dir_all(dest).map_err(err)?;
    }
    let mut last = None;
    for entry in entries {
        let name = entry.file_name();
        let name_str = name.to_string_lossy();
        let rel = format!("{prefix}{name_str}");
        let src_path = entry.path();
        let file_type = match entry.file_type() {
            Ok(file_type) => file_type,
            Err(e) => {
                unread.push((rel, err(e)));
                continue;
            }
        };
        if file_type.is_dir() {
            if skip.contains(&name_str.as_ref()) {
                continue;
            }
            let sub: Vec<(PathBuf, &[&str])> = dests
                .iter()
                .filter(|(_, extra)| !extra.contains(&name_str.as_ref()))
                .map(|(d, extra)| (d.join(&name), *extra))
                .collect();
            if sub.is_empty() {
                continue;
            }
            let sub_refs: Vec<(&Path, &[&str])> = sub.iter().map(|(d, e)| (d.as_path(), *e)).collect();
            copy_entries(&src_path, &format!("{rel}/"), &sub_refs, how, unread)?;
        } else if file_type.is_file() {
            if name_str.ends_with(TEMP_SUFFIX) {
                continue;
            }
            let bytes = match read(&src_path) {
                Ok(bytes) => bytes,
                Err(e) => {
                    unread.push((rel, err(e)));
                    continue;
                }
            };
            for (dest, _) in dests {
                replace_file(&dest.join(&name), &bytes, |file| if flush { file.sync_all() } else { Ok(()) })?;
            }
            last = Some(name);
        }
    }
    // The renames before it in this folder come with the last one.
    if let Some(name) = last.filter(|_| flush) {
        for (dest, _) in dests {
            flush_rename(&dest.join(&name));
        }
    }
    Ok(())
}

/// Remove whatever is in `dest` but not in `src` (files and folders), so a
/// refreshed copy matches its source exactly. Names in `skip` and `keep` are
/// left alone. A source `classes` folder that lists nothing while the copy has
/// classes looks like a cloud drive still filling in its listing, so nothing
/// under it is removed.
pub fn prune_extra(src: &Path, dest: &Path, skip: &[&str], keep: &[&str]) -> Result<(), String> {
    let Ok(entries) = fs::read_dir(dest) else { return Ok(()) };
    for entry in entries {
        let entry = entry.map_err(err)?;
        let name = entry.file_name();
        let name_str = name.to_string_lossy();
        if skip.contains(&name_str.as_ref()) || keep.contains(&name_str.as_ref()) {
            continue;
        }
        let in_src = src.join(&name);
        let is_dir = entry.file_type().map(|t| t.is_dir()).unwrap_or(false);
        if is_dir {
            if in_src.is_dir() {
                let src_empty = fs::read_dir(&in_src).map(|mut d| d.next().is_none()).unwrap_or(true);
                if name_str == "classes" && src_empty {
                    continue;
                }
                prune_extra(&in_src, &entry.path(), skip, &[])?;
            } else {
                fs::remove_dir_all(entry.path()).map_err(err)?;
            }
        } else if !in_src.is_file() {
            fs::remove_file(entry.path()).map_err(err)?;
        }
    }
    Ok(())
}

/// Whether `path` lies inside `base` (no `..` tricks). Used to keep the
/// delete command away from anything but the app's own local folder.
pub fn is_within(base: &Path, path: &Path) -> bool {
    !path.components().any(|c| matches!(c, Component::ParentDir)) && path.starts_with(base) && path != base
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::Cell;

    fn scratch(name: &str) -> PathBuf {
        let n = TEMP_COUNTER.fetch_add(1, Ordering::Relaxed);
        let dir = std::env::temp_dir().join(format!("ck-fsops-{}-{name}-{n}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn put(path: &Path, text: &str) {
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, text).unwrap();
    }

    #[test]
    fn writes_atomically_and_replaces_an_existing_file() {
        let d = scratch("write");
        let f = d.join("a.csv");
        write_via_temp(&f.to_string_lossy(), b"one", None).unwrap();
        write_via_temp(&f.to_string_lossy(), b"two", None).unwrap();
        assert_eq!(fs::read_to_string(&f).unwrap(), "two");
        let leftovers = fs::read_dir(&d).unwrap().filter(|e| e.as_ref().unwrap().file_name().to_string_lossy().ends_with(TEMP_SUFFIX)).count();
        assert_eq!(leftovers, 0);
    }

    #[test]
    fn has_the_new_contents_on_the_disk_before_they_replace_the_old() {
        let d = scratch("flush");
        let f = d.join("marks.csv");
        put(&f, "old");
        let flushes = Cell::new(0);
        replace_file(&f, b"new marks", |file| {
            flushes.set(flushes.get() + 1);
            assert_eq!(file.metadata()?.len(), 9);
            assert_eq!(fs::read_to_string(&f)?, "old");
            file.sync_all()
        })
        .unwrap();
        assert_eq!(flushes.get(), 1);
        assert_eq!(fs::read_to_string(&f).unwrap(), "new marks");
    }

    #[test]
    fn keeps_the_old_file_when_the_disk_is_full_failing_or_gone() {
        let d = scratch("refused");
        let f = d.join("marks.csv");
        put(&f, "old");
        let codes: &[i32] = if cfg!(windows) { &[112, 1117, 1167] } else { &[28, 5] };
        for &code in codes {
            assert!(replace_file(&f, b"new", |_| Err(io::Error::from_raw_os_error(code))).is_err());
            assert_eq!(fs::read_to_string(&f).unwrap(), "old");
            // The temp file isn't whole, so it goes.
            assert_eq!(fs::read_dir(&d).unwrap().count(), 1);
        }
    }

    #[test]
    fn tries_again_when_a_file_is_held_for_a_moment() {
        let tries = Cell::new(0);
        let held = |until: i32| {
            tries.set(0);
            with_retry(|| {
                tries.set(tries.get() + 1);
                if tries.get() < until { Err(io::Error::from_raw_os_error(32)) } else { Ok("done") }
            })
        };
        assert_eq!(held(3).unwrap(), "done");
        assert_eq!(tries.get(), 3);
        assert!(held(9).is_err());
        assert_eq!(tries.get(), 5);
    }

    #[test]
    fn still_saves_on_a_drive_that_cannot_flush() {
        let d = scratch("no-flush");
        let f = d.join("marks.csv");
        put(&f, "old");
        // What such a drive answers: ERROR_INVALID_FUNCTION on Windows, EINVAL elsewhere.
        let cannot = if cfg!(windows) { 1 } else { 22 };
        replace_file(&f, b"new", |_| Err(io::Error::from_raw_os_error(cannot))).unwrap();
        assert_eq!(fs::read_to_string(&f).unwrap(), "new");
    }

    #[test]
    fn refuses_to_recreate_a_missing_root() {
        let d = scratch("root");
        let root = d.join("ClassKernel");
        let f = root.join("classes").join("10A").join("marks.csv");
        let res = write_via_temp(&f.to_string_lossy(), b"x", Some(&root.to_string_lossy()));
        assert!(res.is_err());
        assert!(!root.exists());
        fs::create_dir_all(&root).unwrap();
        write_via_temp(&f.to_string_lossy(), b"x", Some(&root.to_string_lossy())).unwrap();
        assert_eq!(fs::read_to_string(&f).unwrap(), "x");
    }

    #[test]
    fn copies_once_into_a_backup_and_a_copy_with_their_own_skips() {
        let d = scratch("copy");
        let src = d.join("data");
        put(&src.join("behaviours.csv"), "b");
        put(&src.join("classes/10A/marks.csv"), "m");
        put(&src.join("exports/report.xlsx"), "x");
        put(&src.join("backups/2026-01-01_080000/old.csv"), "old");
        put(&src.join(format!("classes/10A/marks.csv.1-1{TEMP_SUFFIX}")), "half");
        let backup = src.join("backups").join("2026-02-02_080000");
        let copy = d.join("local-copy");
        copy_tree(&src, &[(&backup, &[]), (&copy, &["exports"])], &["backups"], true).unwrap();
        assert_eq!(fs::read_to_string(backup.join("classes/10A/marks.csv")).unwrap(), "m");
        assert!(backup.join("exports/report.xlsx").exists());
        assert!(!backup.join("backups").exists());
        assert_eq!(fs::read_to_string(copy.join("behaviours.csv")).unwrap(), "b");
        assert!(!copy.join("exports").exists());
        assert!(!copy.join(format!("classes/10A/marks.csv.1-1{TEMP_SUFFIX}")).exists());
    }

    #[test]
    fn copies_the_rest_when_a_file_cannot_be_read_and_says_which() {
        let d = scratch("unreadable");
        let src = d.join("data");
        for file in ["behaviours.csv", "classes/10A/attendance.csv", "classes/10A/marks.csv", "classes/10B/marks.csv", "topics.csv"] {
            put(&src.join(file), file);
        }
        // As Windows answers for one that is open in Excel. (Permissions don't stop the user who runs these tests everywhere.)
        let read = |path: &Path| if path.ends_with("10A/marks.csv") { Err(io::Error::other("in use")) } else { fs::read(path) };
        let backup = d.join("backup");
        let mut unread = Vec::new();
        copy_entries(&src, "", &[(&backup, &[])], &Copying { skip: &[], flush: true, read: &read }, &mut unread).unwrap();
        assert_eq!(unread, [("classes/10A/marks.csv".to_string(), "in use".to_string())]);
        for file in ["behaviours.csv", "classes/10A/attendance.csv", "classes/10B/marks.csv", "topics.csv"] {
            assert_eq!(fs::read_to_string(backup.join(file)).unwrap(), file);
        }
        assert!(!backup.join("classes/10A/marks.csv").exists());
    }

    #[test]
    fn a_backup_needs_the_apps_own_files() {
        for rel in ["topics.csv", "classes/10A/class.md", "classes/10A/MARKS.CSV", "classes/10A/"] {
            assert!(is_needed(rel), "{rel}");
        }
        for rel in ["Plan.gdoc", "exports/marks.csv", "classes/10A/~$marks.csv", "layouts/.trash-Lab/desks.csv", "desktop.ini"] {
            assert!(!is_needed(rel), "{rel}");
        }
    }

    #[test]
    fn reads_what_excel_saved_as_ordinary_csv() {
        // Zoë in Windows-1252, with its curly quote and euro sign.
        assert_eq!(decode(b"s1,Zo\xeb,O\x92Neill,\x805".to_vec()), "s1,Zoë,O’Neill,€5");
        // The app's own UTF-8 stays as it is, also around one damaged byte.
        assert_eq!(decode("s1,Zoë,–".into()), "s1,Zoë,–");
        assert_eq!(decode([ "Zoë,".as_bytes(), b"Andr\xe9", ",Chloë".as_bytes()].concat()), "Zoë,André,Chloë");
        assert_eq!(decode("\u{feff}id,first_name".into()), "id,first_name");
        assert_eq!(decode(Vec::new()), "");
    }

    #[test]
    fn prunes_what_the_source_no_longer_has_but_keeps_listed_names() {
        let d = scratch("prune");
        let src = d.join("data");
        let copy = d.join("copy");
        put(&src.join("classes/10B/marks.csv"), "m");
        put(&copy.join("classes/10B/marks.csv"), "m");
        put(&copy.join("classes/10A/marks.csv"), "renamed away");
        put(&copy.join("classes/10B/stale.csv"), "s");
        put(&copy.join(".source.json"), "{}");
        prune_extra(&src, &copy, &["backups"], &[".source.json"]).unwrap();
        assert!(!copy.join("classes/10A").exists());
        assert!(!copy.join("classes/10B/stale.csv").exists());
        assert!(copy.join("classes/10B/marks.csv").exists());
        assert!(copy.join(".source.json").exists());
    }

    #[test]
    fn keeps_classes_when_the_source_lists_none_yet() {
        let d = scratch("partial");
        let src = d.join("data");
        let copy = d.join("copy");
        fs::create_dir_all(src.join("classes")).unwrap();
        put(&copy.join("classes/10A/marks.csv"), "m");
        prune_extra(&src, &copy, &[], &[]).unwrap();
        assert!(copy.join("classes/10A/marks.csv").exists());
    }

    #[test]
    fn is_within_only_allows_paths_below_the_base() {
        let base = Path::new("/app/local");
        assert!(is_within(base, Path::new("/app/local/offline-base")));
        assert!(!is_within(base, Path::new("/app/local")));
        assert!(!is_within(base, Path::new("/app/local/../data")));
        assert!(!is_within(base, Path::new("/data/ClassKernel")));
    }
}
