# Install or publish an AX release

Each release contains three ZIPs. The plugin includes both skills, the comparison commands and the optional review hook for Codex and Claude Code. Each standalone skill ZIP includes its instructions, license and any references it needs.

| What you want | Latest release download |
| --- | --- |
| Both skills and local commands for a coding agent | [ax-plugin.zip](https://github.com/diwank-memstore/ax/releases/latest/download/ax-plugin.zip) |
| AX principles for a hosted chat | [ax.zip](https://github.com/diwank-memstore/ax/releases/latest/download/ax.zip) |
| Slim patch review for a hosted chat | [slim.zip](https://github.com/diwank-memstore/ax/releases/latest/download/slim.zip) |
| SHA-256 checksums for all three downloads | [SHA256SUMS](https://github.com/diwank-memstore/ax/releases/latest/download/SHA256SUMS) |

The latest links start working when the first release is published and follow subsequent releases. For builds from `main`, install the repository marketplace or download a standalone skill from the project site. [Codex and ChatGPT](install-codex-chatgpt.md) · [Claude](install-claude.md) · [Antigravity CLI](install-antigravity.md)

## Download and check a specific version

Choose a published tag on the [Releases page](https://github.com/diwank-memstore/ax/releases). Set `tag` to that tag. With the GitHub CLI, download all four assets into a new directory so the checksum file and the ZIPs come from the same release.

```sh
tag=v0.2.1
mkdir "ax-$tag" && cd "ax-$tag"
gh release download "$tag" --repo diwank-memstore/ax --pattern '*.zip' --pattern SHA256SUMS
sha256sum -c SHA256SUMS
```

On macOS, use `shasum -a 256 -c SHA256SUMS`. Check that all three filenames report `OK`. To install the plugin, follow the extraction and installation commands for your client. Keep standalone skill ZIPs intact for upload. [GitHub CLI download options](https://cli.github.com/manual/gh_release_download)

## Prepare a release

Choose a plugin version in `MAJOR.MINOR.PATCH` form. Set `version` to that value in both [plugin.json](../plugin.json) and [.claude-plugin/plugin.json](../.claude-plugin/plugin.json). From the repository root, run `npm version 0.2.1 --no-git-tag-version --ignore-scripts`, substituting your chosen version for `0.2.1`. This sets the Jibe CLI version in `package.json` and `package-lock.json`. Commit those files with the plugin manifests and everything you intend to ship. The package builder reads the named Git revision, so local edits made after that commit will be absent from the release.

From the repository root, use Node 24 and a Git version that supports `git archive --mtime` to check the release commit and build the archives. Give the package builder a new or empty output directory.

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
npm run verify
npm run challenge
out=$(mktemp -d)
node scripts/package-release.mjs HEAD "$out"
(cd "$out" && sha256sum -c SHA256SUMS)
unzip -l "$out/ax-plugin.zip"
```

Check the plugin manifest and marketplace entries at the archive root, the two `skills/` folders and the `bin/jibe` command. Check the contents of the standalone skills with `unzip -l "$out/ax.zip"` and `unzip -l "$out/slim.zip"`. Each has one top-level folder named for its skill.

## Publish and retry

Once the release commit is on the remote, tag that commit with `v` followed by the plugin version. Pushing the tag starts the GitHub Actions release workflow.

```sh
version=$(node -p "require('./plugin.json').version")
tag="v$version"
git tag -a "$tag" -m "AX $tag" HEAD
git push origin "refs/tags/$tag"
```

Open **Actions** in the repository and follow the run for that tag. Once it succeeds, open the release page, check the four asset names, and verify the downloads using the steps above.

If the run fails, read the failing step before retrying. The workflow uploads the four assets to a draft, then publishes it. [Release runs on GitHub](https://github.com/diwank-memstore/ax/actions/workflows/release.yml) · [Workflow source](../.github/workflows/release.yml)

- **Interrupted upload or transient service failure.** In Actions, open the run for the same tag and choose **Re-run all jobs**. The workflow checks existing files byte for byte and uploads any missing draft assets. [GitHub workflow reruns](https://cli.github.com/manual/gh_run_rerun)
- **Mismatched asset or a fix to the tagged source.** Inspect the mismatch. If the release needs different files, commit the fix, update the manifest versions and publish under a fresh tag. That preserves the earlier download for people who already installed it.
