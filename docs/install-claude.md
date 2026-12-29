# Use AX in Claude

Use the AX skill to review how a coding agent would find its way through a project. Use Slim to check whether a patch does what you asked for. Both work in a Claude conversation. Claude Code can also run the project's tests from your checkout.

## Claude.ai

1. Download the skill you want. Keep it zipped. [AX principles](https://diwank-memstore.github.io/ax/ax.zip) · [Slim patch review](https://diwank-memstore.github.io/ax/slim.zip)
2. Open **Plugins** in Claude's sidebar, choose **Add → Upload plugin**, and select the ZIP. Repeat for the second skill if you want both. If your sidebar shows **Customize**, open **Skills → + → Create skill → Upload a skill**. [Anthropic’s skill installation guide](https://support.claude.com/en/articles/12512180-use-skills-in-claude)
3. Start a chat and attach the material you want reviewed. For AX, attach your project's README and ask, “Use AX. Can a new contributor find the first test to run?” For Slim, attach the original request and the patch and ask, “Use Slim. Which changes conflict with what I asked for? Which would you need to run to check?”

The project-site ZIPs follow the published site from `main`. For a tagged version, select the ZIP from the corresponding release and upload it using the same steps. [Release ax.zip](https://github.com/diwank-memstore/ax/releases/latest/download/ax.zip) · [Release slim.zip](https://github.com/diwank-memstore/ax/releases/latest/download/slim.zip)

If you have a checkout of AX, you can create the same ZIPs from its current commit. Run these commands from the repository root. Each archive includes the skill folder, its license and any references it needs.

```sh
git archive --output=../ax.zip HEAD:skills ax
git archive --output=../slim.zip HEAD:skills slim
```

## Claude Code CLI

With Claude Code installed, run these commands in your terminal. The marketplace is called `agent-experience`. Installing `ax` gives you both skills.

```sh
claude plugin marketplace add diwank-memstore/ax
claude plugin install ax@agent-experience
claude plugin list
```

Look for `ax@agent-experience` in the list. To install from a local AX checkout, replace `diwank-memstore/ax` in the first command with the checkout's absolute path. [Claude Code plugin installation](https://code.claude.com/docs/en/plugins/install)

Open a new `claude` session in the project you want to review. Enter either of these prompts at the Claude Code prompt.

```text
/ax:ax Read the setup guide. What would the next agent have trouble checking?
/ax:slim Review this branch against main. I asked for free shipping at $50. Check a $50 order and show me what checkout charges.
```

The plugin's comparison commands need Git, Node 24 and a trusted checkout. They run project code. To replay saved TypeScript decisions, [install the full Jibe CLI](../README.md#install-the-cli). The skills use the current Claude session. A separate model review or stop-hook assessment requires its own setup. [Optional model checks](slim.md)

## Install a tagged plugin release

Download the plugin from GitHub Releases when a published version is available. To keep a specific version, select its tag and verify the checksums before extracting it. [Latest ax-plugin.zip](https://github.com/diwank-memstore/ax/releases/latest/download/ax-plugin.zip) · [Choose and verify a release](releasing.md#download-and-check-a-specific-version)

From the folder containing the verified ZIP, install the plugin for Claude Code. Use a fresh directory for each version and keep the extracted plugin in place after installation.

```sh
unzip ax-plugin.zip -d ax-plugin
claude plugin marketplace add "$PWD/ax-plugin"
```

Claude Code switches the existing `agent-experience` registration to the new folder if you previously installed from GitHub or another release. For a first installation, run `claude plugin install ax@agent-experience`. If AX is already installed, run `claude plugin update ax@agent-experience`. Check the version and folder with `claude plugin list --json`, then start a new Claude Code session.
