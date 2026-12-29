# Use AX in Antigravity CLI

Install Antigravity CLI and sign in if this is your first session. The shell command is `agy`. [Google’s CLI setup guide](https://antigravity.google/docs/getting-started/?tab=cli)

Install the AX plugin from GitHub, then check which skills Antigravity loaded.

```sh
agy plugin install https://github.com/diwank-memstore/ax
agy plugin list --json
```

Look for the plugin named `ax` with `"enabled": true` and both `ax` and `slim` in its skills list. To install the version in a local AX checkout, run `agy plugin install "$PWD"` from that checkout. [Antigravity plugin commands](https://antigravity.google/docs/plugins/)

Start `agy` in the project you want to work on. Enter one of these prompts in the session.

- `/ax Can the next agent find the rule for free shipping and the test that checks it?`
- `/slim Review my changes against main. I asked for free shipping on orders of $50 or more. Express shipping should keep its current price.`

Give `/slim` the original request and the revision you want to compare against. The review runs in your Antigravity session. If the agent needs to run the plugin’s comparison commands, it needs Git, Node 24 and two revisions you trust. [How Antigravity invokes skills](https://antigravity.google/docs/skills/)

## Install a tagged plugin release

Download the plugin from GitHub Releases when a published version is available. To keep a specific version, select its tag and verify the checksums before extracting it. [Latest ax-plugin.zip](https://github.com/diwank-memstore/ax/releases/latest/download/ax-plugin.zip) · [Choose and verify a release](releasing.md#download-and-check-a-specific-version)

From the folder containing the verified ZIP, install it in Antigravity. Use a fresh directory for each version and keep the extracted plugin in place after installation.

```sh
unzip ax-plugin.zip -d ax-plugin
agy plugin install "$PWD/ax-plugin"
agy plugin list --json
```
