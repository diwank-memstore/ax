# Use AX in Codex or ChatGPT

Choose **ax** when you want to make a project easier for the next agent to work on. Choose **slim** to review a change against the request that led to it. The AX plugin includes both skills.

## Codex CLI

Register this repository as a marketplace, install AX, then list the installed plugins to check that `ax@agent-experience` is enabled.

```sh
codex plugin marketplace add diwank-memstore/ax
codex plugin add ax@agent-experience
codex plugin list --marketplace agent-experience --json
```

Start Codex in the project you want to review. Try `$ax:slim Review this branch against main. Orders of exactly $50 should ship free. Check what checkout charges.` For the principles, try `$ax:ax Which decisions would the next agent have trouble finding?`

To install from a local AX checkout, pass its directory to `codex plugin marketplace add`. The marketplace file is [under .agents/plugins](../.agents/plugins/marketplace.json) and points to the [plugin at the repository root](../plugin.json). See [OpenAI's plugin packaging guide](https://developers.openai.com/plugins/build/plugins).

## Install a tagged plugin release

Download the plugin from GitHub Releases when a published version is available. To keep a specific version, select its tag and verify the checksums before extracting it. [Latest ax-plugin.zip](https://github.com/diwank-memstore/ax/releases/latest/download/ax-plugin.zip) · [Choose and verify a release](releasing.md#download-and-check-a-specific-version)

Start from the folder containing the verified ZIP. Use a fresh directory for each version and keep the extracted plugin in place after installation.

```sh
unzip ax-plugin.zip -d ax-plugin
codex plugin marketplace list --json
```

Look for `agent-experience` in that list. If it points to GitHub or a previous release folder, remove that registration before adding the new one. If AX is installed, run `codex plugin remove ax@agent-experience` first. Then run `codex plugin marketplace remove agent-experience`. If this is your first installation, continue directly with the commands below.

```sh
codex plugin marketplace add "$PWD/ax-plugin"
codex plugin add ax@agent-experience
codex plugin list --marketplace agent-experience --json
```

Check that the installed version matches your tag and the marketplace source points to the new folder. Start a fresh Codex session.

## ChatGPT

If your account has the **Skills** tab, upload the skill you want. Download [ax.zip](https://diwank-memstore.github.io/ax/ax.zip) for the principles or [slim.zip](https://diwank-memstore.github.io/ax/slim.zip) for patch review. For a published version, use the ZIP from its release instead. [Release ax.zip](https://github.com/diwank-memstore/ax/releases/latest/download/ax.zip) · [Release slim.zip](https://github.com/diwank-memstore/ax/releases/latest/download/slim.zip)

To package the same files from a local AX checkout, run either command.

```sh
git archive --output=ax.zip HEAD:skills ax
git archive --output=slim.zip HEAD:skills slim
```

Each ZIP holds one skill folder with its instructions, license and any references. In ChatGPT, open **Plugins → Skills → Add → Upload from your computer** and select the ZIP. Skill availability depends on your account and workspace settings. See [Skills in ChatGPT](https://help.openai.com/en/articles/20001066-skills-in-chatgpt).

For a review in chat, attach the patch and include the original request. Try “Use slim to review this patch. Orders of exactly $50 should ship free. Does the checkout change preserve that rule?” Include the test output if you ran the change locally. To have an agent run the checks, use a Codex task with access to the checkout.

### Install for a workspace

A workspace admin can make both skills available together. In the Admin Console, choose the workspace and open **Plugins → Add → Import marketplace**. Enter `https://github.com/diwank-memstore/ax` as the source. Leave **Path** empty since the marketplace is at the repository root. After import, set the installation policy for AX. See [OpenAI's workspace marketplace guide](https://help.openai.com/en/articles/20001504-importing-and-syncing-plugin-marketplaces-from-github).

Members can then find **AX** in their workspace plugin directory. Once installed, select it with an `@` mention and include the request and files to review. See [Plugins in ChatGPT](https://help.openai.com/en/articles/20001256-plugins-in-chatgpt).
