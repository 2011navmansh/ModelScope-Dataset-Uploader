# ModelScope Dataset: extract permanent download URL + streaming URL

**Purpose:** The user gives a ModelScope dataset URL ending in `/files`. Your job is to **extract the permanent direct download URL and the streaming URL of the file(s)** via the API — fast, no browser clicking, no token for public datasets.

**Output is whatever the user asked for, not assumed:**
- "is video ka link do / src me laga do" → return the **bare URL** (and optionally the ready `<video src="...">` snippet).
- "image ka URL do" → bare URL for `<img src="...">`.
- "sab files ke download links txt me do" → only then write a `.txt`.
- Never force a txt, table of sizes, or SHAs unless asked.

Verified on `www.modelscope.ai` on 2026-12-03.

---

## 60-second workflow

1. **Parse the input URL** (must end with `/files`, strip query first):
   `https://www.modelscope.ai/datasets/navmansh/quartz-grid-zero-700/files`
   - `hostRoot = scheme://authority` → `https://www.modelscope.ai`
   - `owner = navmansh`, `repo = quartz-grid-zero-700` (segments after `/datasets/`)
   - **Use the same host as the input.** `.ai` and `.cn` are different backends; these examples exist only on `.ai` (`.cn` → `dataset not found`).

2. **List files via API (GET):**
   ```
   {hostRoot}/api/v1/datasets/{owner}/{repo}/repo/tree?Revision=master&Recursive=True&PageNumber=1&PageSize=100
   ```
   - Params are **case-sensitive**: `Revision`, `Recursive`, `PageNumber`, `PageSize`. Lowercase `revision=master` → **HTTP 405**.
   - Response: `{"Code":200,"Data":{"Files":[{"Path":"...","Type":"blob","Size":...,"Sha256":"..."}]}}`.
   - **Paginate** until a page has fewer than `PageSize` items.
   - Keep `Type == "blob"` only; skip folders (`Type == "tree"`).
   - **Always skip `.gitattributes` and `README.md`** — do not count them.
   - Use `Path`, not `Name` (files may be in subfolders).

3. **Build the permanent URL for each remaining file:**
   ```
   {hostRoot}/api/v1/datasets/{owner}/{repo}/repo?Revision=master&FilePath={URL-encoded Path}
   ```
   - Encode with `[uri]::EscapeDataString($path)` (PowerShell) or `urllib.parse.quote(path, safe='')` (Python).
   - This form works for **all** filenames, including spaces, `&`, `(`, `)`, `[`, `]`.
   - Alternative for **simple filenames only**:
     `{hostRoot}/datasets/{owner}/{repo}/resolve/master/{encoded Path}?view=false`
   - Both are **stable/permanent**. Each request returns `302` → signed `cdn-lfs-*.modelscope.ai?...auth_key=...` URL. **Do not return the CDN URL** — it expires; the permanent URL regenerates it.
   - Private/gated repos: add `Authorization: Bearer ms-<token>` header.

4. **Streaming URL = the same permanent URL.** There is no separate streaming API. It supports HTTP byte ranges:
   ```
   curl -L -H "Range: bytes=0-1023" "<permanent URL>"
   ```
   Success = `HTTP 206 Partial Content`, `Accept-Ranges: bytes`, `Content-Range: bytes 0-1023/<total>`, correct `Content-Type` (`video/mp4`, `image/png`, `application/octet-stream`).
   - For `<video src>` / `<img src>`: paste the permanent URL directly; the browser streams via Range automatically.
   - If the user says "video is jagah par src me dal do", output the URL ready to paste, e.g.:
     ```html
     <video src="https://www.modelscope.ai/api/v1/datasets/navmansh/echo-field-8472-188/repo?Revision=master&FilePath=I%20Built%20the%20Tool%20Every%20MSTS%20%26%20Open%20Rails%20User%20Needs%20(No%20More%20Missing%20Consists!)%20%5Bz5AgfYmEIW0%5D.mp4" controls></video>
     ```
   - Note: API-route redirects carry `Content-Disposition: attachment;filename="<encoded name>"`; media still streams, but when downloading with curl use `-o "real-name.mp4"` (or `-J`) to avoid a `%20`-style filename.

5. **Return only the requested artifact.** Bare URL(s) by default. Write a txt only if explicitly requested (`N | filename | size | sha256 | download_url | stream_url`). Report the file count after skipping the two metadata files only when relevant.

---

## Verified regression checks

Counts below are a **snapshot from 2026-12-03 10:35 UTC** — `quartz-grid-zero-700` grew from 31 to 51 files within minutes while being uploaded. **Never hardcode counts; always call the tree API fresh.**

| Dataset (`/files`) | API files | After skip | Checked |
|---|---|---|---|
| `navmansh/quartz-grid-zero-700` | 31 | **29 zips** | zip URL → 206, `application/octet-stream`, `Accept-Ranges: bytes` |
| `navmansh/lumen-archive-one-463` | 3 | **1** (`Untitled.png`) | 206, `image/png`, `Content-Range: bytes 0-99/350647` |
| `navmansh/echo-field-8472-188` | 3 | **1** (mp4 with spaces, `&`, `()`, `[]`) | 206, `video/mp4`, `Content-Range: bytes 0-1023/56286637` |

Example from the user's zip link — permanent URL:
`https://www.modelscope.ai/datasets/navmansh/quartz-grid-zero-700/resolve/master/BRW_DDU_22805_WAP4.zip?view=false`
Canonical equivalent (works for every filename):
`https://www.modelscope.ai/api/v1/datasets/navmansh/quartz-grid-zero-700/repo?Revision=master&FilePath=BRW_DDU_22805_WAP4.zip`

---

## Ready-to-run PowerShell extractor (tested on all three datasets)

Prints **bare permanent URLs** by default. `-OutFile` is optional — used only if a txt is requested. `-VerifyStream` Range-checks each URL.

```powershell
param(
  [Parameter(Mandatory=$true)][string]$DatasetUrl,
  [string]$OutFile = "",
  [switch]$VerifyStream
)

$ErrorActionPreference = "Stop"
$u = [uri]$DatasetUrl
if ($u.AbsolutePath -notmatch '/files/?$') { throw "Dataset URL must end with /files : $DatasetUrl" }
$hostRoot = "$($u.Scheme)://$($u.Authority)"
$seg = @($u.AbsolutePath.Trim('/') -split '/')
if ($seg.Count -lt 4 -or $seg[0] -ne 'datasets') { throw "Expected .../datasets/{owner}/{name}/files" }
$owner = $seg[1]
$repo  = $seg[2]

$all = New-Object System.Collections.Generic.List[object]
$page = 1
$pageSize = 100
do {
  $treeUrl = "$hostRoot/api/v1/datasets/$owner/$repo/repo/tree?Revision=master&Recursive=True&PageNumber=$page&PageSize=$pageSize"
  $json = (Invoke-WebRequest -Uri $treeUrl -UseBasicParsing -TimeoutSec 60).Content | ConvertFrom-Json
  if ($json.Code -ne 200) { throw "Tree API failed: $($json.Message)" }
  $batch = @($json.Data.Files)
  foreach ($f in $batch) { $all.Add($f) }
  $count = $batch.Count
  $page++
} while ($count -ge $pageSize)

$skip = @('.gitattributes', 'README.md')
$rows = New-Object System.Collections.Generic.List[string]
foreach ($f in $all) {
  if ($f.Type -ne 'blob' -or $skip -contains $f.Path) { continue }
  $enc = [uri]::EscapeDataString($f.Path)
  $url = "$hostRoot/api/v1/datasets/$owner/$repo/repo?Revision=master&FilePath=$enc"
  if ($VerifyStream) {
    $code = & curl.exe -g -sS -L -o NUL -w '%{http_code}' -H 'Range: bytes=0-1023' $url 2>$null
    if ($code -ne '206') { throw "Range check failed for $($f.Path): HTTP $code" }
  }
  $rows.Add(("{0}`t{1}`t{2}" -f $f.Path, $f.Size, $url))
}
if ($OutFile) {
  [System.IO.File]::WriteAllLines([System.IO.Path]::GetFullPath($OutFile), $rows, [System.Text.UTF8Encoding]::new($false))
  "Wrote $($rows.Count) links to $OutFile"
} else {
  $rows | ForEach-Object { ($_ -split "`t")[2] }
}
```

Usage:
```
.\get-links.ps1 -DatasetUrl "https://www.modelscope.ai/datasets/navmansh/echo-field-8472-188/files"
.\get-links.ps1 -DatasetUrl ".../quartz-grid-zero-700/files" -OutFile links.txt -VerifyStream
```

**Python core (prints bare URLs):**
```python
import urllib.parse, requests
url = "https://www.modelscope.ai/datasets/navmansh/echo-field-8472-188/files"
u = urllib.parse.urlparse(url)
host = f"{u.scheme}://{u.netloc}"
parts = u.path.strip("/").split("/")
owner, repo = parts[1], parts[2]
files, page = [], 1
while True:
    r = requests.get(f"{host}/api/v1/datasets/{owner}/{repo}/repo/tree",
                     params={"Revision":"master","Recursive":True,"PageNumber":page,"PageSize":100}).json()
    batch = r["Data"]["Files"]
    files += batch
    if len(batch) < 100: break
    page += 1
for f in files:
    if f["Type"] != "blob" or f["Path"] in (".gitattributes", "README.md"): continue
    p = urllib.parse.quote(f["Path"], safe="")
    print(f"{host}/api/v1/datasets/{owner}/{repo}/repo?Revision=master&FilePath={p}")
```

---

## Manual curl checks

```bash
# List files
curl -sS "https://www.modelscope.ai/api/v1/datasets/navmansh/echo-field-8472-188/repo/tree?Revision=master&Recursive=True&PageNumber=1&PageSize=100"

# Get the file (302 -> signed CDN); save with a clean name
curl -g -L -o "video.mp4" "https://www.modelscope.ai/api/v1/datasets/navmansh/echo-field-8472-188/repo?Revision=master&FilePath=I%20Built%20the%20Tool%20Every%20MSTS%20%26%20Open%20Rails%20User%20Needs%20(No%20More%20Missing%20Consists!)%20%5Bz5AgfYmEIW0%5D.mp4"

# Streaming proof: expect 206 + Content-Range + video/mp4
curl -g -L -D - -o NUL -H "Range: bytes=0-1023" "<permanent URL>"
```

---

## Pitfalls (observed in testing)

| Symptom | Cause | Fix |
|---|---|---|
| `HTTP 405 Method Not Allowed` | Lowercase `revision=master` on tree API | Use `Revision=master&Recursive=True&PageNumber=1&PageSize=100` |
| `dataset not found` on `.cn` | Dataset is on `.ai` only | Use the host from the input `/files` URL |
| `HTTP 400 Bad Request` from `/resolve/master/...` | Filename has `&`, `(`, `)`, `[`, `]` | Use canonical `/api/v1/.../repo?Revision=master&FilePath=` URL |
| `curl: (3) bad range in position ...` | curl globbing on `[...]` in URL | Add `-g` / `--globoff` |
| Saved name `I%20Built...mp4` | API route encodes `Content-Disposition` filename | Use `-o "real-name.mp4"` or `curl -J` |
| Link "stops working" later | Saved the expiring `cdn-lfs-...auth_key=...` URL | Save the permanent `/api/.../repo?...` or `/resolve/master/...` URL |
| 31 links instead of 29 | Counted `.gitattributes` + `README.md` | Skip those two paths |
| Missing files in big datasets | Only page 1 read | Loop until `len(page) < PageSize` |
| Empty `Data.Files` | Wrong owner/repo parse | Parse `/datasets/{owner}/{repo}/files` segments, not page title |

**PowerShell gotchas:** `curl` is an alias for `Invoke-WebRequest` — call `curl.exe`. `H` and `?` are aliases for `Get-History` — don't name helper functions `H`. Use `curl -g` for URLs with brackets.
