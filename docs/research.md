# Research and prior art

**If you read three things**, start with [Danglot et al.](https://arxiv.org/abs/1902.08482) for generating examples that separate revisions, [Zave and Jackson](https://pamelazave.com/4dc.pdf) for the gap between a program and a requirement, and [Parnas](https://www.cs.lafayette.edu/~gexia/cs301/resources/parnas.html) for deciding where to put a boundary.

These are annotated references for the [design decisions](design.md), [laws and maxims](principles.md) and [agent experience principles](agent-experience.md). The applications to `jibe` are our interpretations. A paper can motivate a design without establishing that this tool improves a team's results.

## Requirements and abstractions

| Source | What to take into a review |
| --- | --- |
| [NASA Systems Engineering Handbook, Appendix C](https://www.nasa.gov/reference/system-engineering-handbook-appendix/) | Use the requirement-writing checklist to ask whether a statement has a clear subject, is feasible and can be verified. Replace “fast” with a bound, workload and measurement method when speed is a requirement. |
| Zave and Jackson, [Four Dark Corners of Requirements Engineering](https://pamelazave.com/4dc.pdf) · [published version](https://doi.org/10.1145/237432.237434) | Distinguish what the world already supplies from what the machine promises and what the user actually needs. This is the basis for our sufficiency test. |
| Letier, [Reasoning about Agents in Goal-Oriented Requirements Engineering](https://research.dial.uclouvain.be/entities/publication/65c83573-a8c5-4d7f-a254-0e5d48b78c87) | Refine a goal into obligations under assumptions and assign responsibility at the leaves. The agents here include people and systems. LLM delegation is a separate experiment. |
| Parnas, [On the Criteria To Be Used in Decomposing Systems into Modules](https://www.cs.lafayette.edu/~gexia/cs301/resources/parnas.html) | Hide decisions that might change. A hierarchy of dependencies answers a different question from the choice of module boundaries. This is why a code map cannot determine the specification hierarchy. |
| Liskov and Wing, [A Behavioral Notion of Subtyping](https://www.cs.cmu.edu/~wing/publications/LiskovWing94.pdf) | Ask which properties clients can rely on after substitution. For mutable objects, review invariants and histories as well as a single result. |
| MIT 6.102, [Abstract Data Types](https://web.mit.edu/6.102/www/sp24/classes/06-abstract-data-types/) | Representation independence gives a concrete review exercise. Change storage while keeping the public operations fixed, then identify any client that can tell. |

## Type theory and incomplete work

A TypeScript signature such as `(tags: string[]) => string[]` allows sorting, dropping every tag or mutating the input. A stronger specification can talk about the returned values **in relation to the input**. Which mechanism should carry each fact?

| Mechanism | Source and implication |
| --- | --- |
| Ordinary types | [TypeScript's compatibility rules](https://www.typescriptlang.org/docs/handbook/type-compatibility.html) explain structural compatibility and the system's soundness tradeoffs. Use distinct cases for `different`, `same` and `inconclusive` so downstream code can handle missing evidence explicitly. |
| Refinement types | Rondon, Kawaguchi and Jhala, [Liquid Types](https://ranjitjhala.github.io/static/liquid_types.pdf), infer refinements from logical qualifiers. This suggests encoding checkable predicates such as bounds near the data. Refining a type with a predicate is distinct from decomposing a business goal into subgoals. |
| Dependent types and proofs | [Theorem Proving in Lean 4, Propositions and Proofs](https://lean-lang.org/theorem_proving_in_lean4/Propositions-and-Proofs/) explains how a proof inhabits a proposition. A proof of `∀ xs, U(U(xs)) = U(xs)` would cover every list in its formal domain. One passing JavaScript example covers that execution. |
| Typed holes | The [GHC guide](https://downloads.haskell.org/ghc/latest/docs/users_guide/exts/typed_holes.html) shows an expected type, relevant bindings and candidate fits. Omar et al., [Hazelnut](https://arxiv.org/abs/1607.04180), give incomplete terms static meaning. Borrow the shape of a diagnostic for a `jibe` handoff by including the missing result, available facts and a check for completion. |

**Limit of the analogy.** A type checker can tell us a proposed key has type `string → string`. Exact spelling and case folding can both inhabit it. Choosing the domain policy requires information from outside that type. A `jibe` hole is a work item, with no theorem guaranteeing that a proposed resolution is correct.

## Discovering and challenging behavior

- **McKeeman, [Differential Testing for Software](https://www.mrynet.com/FTP/os/DEC/dtj_v10-01_1998.pdf#page=103).** Run comparable systems on the same input and investigate disagreements. For two releases of a library, either side might be wrong.
- **Danglot et al., [An Approach and Benchmark to Detect Behavioral Changes of Commits in Continuous Integration](https://arxiv.org/abs/1902.08482).** Their DCI method amplifies assertions and searches for variations of existing tests that expose the effect of a commit. `jibe` takes a smaller step with deterministic one-argument variations and reports where each came from.
- **Claessen and Hughes, [QuickCheck](https://research.chalmers.se/en/publication/?id=237427).** State executable properties and control the input distribution with generators. A generator that covers the supported domain would improve on blind variations of arbitrary literals.
- **Møller and Torp, [Model-Based Testing of Breaking Changes in Node.js Libraries](https://cs.au.dk/~amoeller/papers/noregretsplus/).** A reusable model of client interactions can generate tests for updated libraries. This suggests a path toward realistic callback and sequence fixtures.
- **Ernst et al., [Dynamically Discovering Likely Program Invariants](https://homes.cs.washington.edu/~mernst/pubs/invariants-tse2001.pdf).** Properties inferred from traces are candidates for investigation. `jibe` keeps the particular observed examples available for review before adopting a general rule.
- **Just et al., [Are Mutants a Valid Substitute for Real Faults in Software Testing?](https://homes.cs.washington.edu/~rjust/publ/mutants_real_faults_fse_2014.pdf).** The relationship between artificial and real faults is an empirical question. Report which faults a suite detected and assess historical regressions separately.

## Communication

- H. P. Grice, [Logic and Conversation](https://web.stanford.edu/class/psych205/papers/Grice-1975.pdf#page=4), introduces the cooperative maxims behind [our four review questions](principles.md#grices-four-maxims). The software examples are our adaptation.
- Bastos, de Mello and Garcia, [Colloquy](https://doi.org/10.5753/jserd.2024.4130), treat API use as a conversation between designer and user. Walk through the dialogue implied by a method name, parameter, result and failure.
- Oberlander, [Grice for graphics](https://benjamins.com/catalog/idj.8.2.05obe) ([author copy](https://www.research.ed.ac.uk/files/26556658/idj95.pdf)), examines what people infer from network diagrams. A reader can easily interpret an arrow as stronger evidence than a static reference provides. Give edges a legend.

## Human UX and agent experience

The [full comparison](ux-to-ax.md) starts with ten traits, then examines 57 design choices. Each entry includes a boundary case or experiment. Its [annotated reading list](ux-to-ax.md#reading-list) covers human performance, accessibility, agent interfaces, memory and evaluation. The [interactive version](ux-to-ax.html) works offline after download.

| Design question | Where the evidence starts | What to try in `jibe` |
| --- | --- | --- |
| Which familiar UX rules survive? | [Nielsen’s heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/), [Shneiderman’s rules](https://www.cs.umd.edu/users/ben/goldenrules.html) and [W3C cognitive accessibility guidance](https://www.w3.org/TR/coga-usable/). [Liu et al.](https://arxiv.org/abs/2605.02729) revisit Nielsen for screen agents. | Compare a detached report with a persistent explorer. Check whether readers can identify the revision and the evidence gap in each. |
| What does a worker already know? | [Jain et al.](https://cdn.amazon.science/8f/83/7407a5634a80a39e82b52ae935fe/on-mitigating-code-llm-hallucinations-with-api-documentation.pdf), Table II, report valid API calls by public corpus frequency. [Zhu et al.](https://arxiv.org/pdf/2602.08316), Table 4, vary access to previous work. | Separate familiar syntax, corrections within the run and knowledge recovered after a reset. Measure first attempts and handoffs separately. |
| How much should a tool reveal? | [SWE-agent](https://arxiv.org/pdf/2405.15793), Table 3, compares search and viewer designs. [Zhang et al.](https://www.alphaxiv.org/abs/2609.35692) study the cost of loading procedural guidance on demand. | Test a short overview and direct access to witnesses. Include a rare inconclusive result that changes the decision. |
| Can reviewers disagree? | [Sharma et al.](https://arxiv.org/abs/2310.13548) study agreement with stated views in text tasks. The effect on code review remains an open question. | Record the reviewer’s evidence before revealing the author’s verdict. Compare missed defects and false alarms against ordinary review. |

## Agents and context

| Source | Question for `jibe` |
| --- | --- |
| Yang et al., [SWE-agent](https://arxiv.org/abs/2405.15793) | The agent-computer interface affects how an agent explores and edits a project. Does a focused diff plus a reproducer make the next correct action easier? |
| Gloaguen et al., [Evaluating AGENTS.md](https://arxiv.org/abs/2602.11988) | Their evaluations found additional context could add cost without a consistent gain in success. Can we keep the default checklist small and make deeper rationale available on demand? |
| Fu et al., [DevEx is for Humans, AX is for Agents](https://getdx.com/research/devex-is-for-humans-ax-is-for-agents/) | This work evaluates transcript context using clarity, actionability, fidelity and efficiency. Keep that question separate from software adherence. |
| Go et al., [SWELSP](https://arxiv.org/abs/2612.29124) | The authors add symbol identifiers to output agents already consume. Would putting a source anchor directly beside a witness reduce repeated searches? |
| [Aider repository map](https://aider.chat/docs/repomap.html) | Ranking relevant definitions within a token budget is useful prior art for focused navigation. What evidence should a map show first when the starting point is a failed promise? |

## Tools and prior art

These are comparisons of documented mechanisms. We have not benchmarked these tools against `jibe`. Several distinct projects use the same name, so each row identifies the implementation.

| Project | Mechanism worth studying | Decision for `jibe` |
| --- | --- | --- |
| [Tracey](https://tracey.bearcove.eu/) | Markdown rule trees, implementation and verification references, and drift reporting. | Use durable IDs for accepted promises. Show link freshness and passing evidence separately. Allow an exploratory diff before adding markers. |
| [Scry · nbaertsch/scry](https://github.com/nbaertsch/scry) | A typed graph joins spec sections, embedded code and Tree-sitter symbols. It reports drift in the links. | Keep the question “did this reference move?” separate from “did this call change?” |
| [Scry markers · prmichaelsen/scry-spec](https://github.com/prmichaelsen/scry-spec) | `@scry.entry` identifies an artifact and `@scry.bind` declares an explicit relationship. | A selective marker can encode intent that a syntax tree cannot infer. Keep it optional for discovery. |
| [StrictDoc](https://strictdoc.readthedocs.io/en/latest/latest/docs/strictdoc_01_user_guide.sdoc.html) | Structured requirements with identifiers, parent and child relations, source links and traceability views. | Adopt explicit traceability where review needs it. Preserve a check on the parent outcome even if every child has a link. |
| [LiveSpec · ftzi/livespec](https://github.com/ftzi/livespec) | Behavior scenarios linked to tests through `@spec` tags. | Pair accepted rules with concrete cases and challenge the checks with plausible faults. |
| [LiveSpec · Rixmerz/livespec](https://github.com/Rixmerz/livespec) | Bidirectional requirements and code navigation, call graphs and impact queries via MCP. | A worker should be able to move both from a changed symbol to affected promises and from a failing promise back to code. |
| [LiveSpec · livespec-ai/livespec](https://github.com/livespec-ai/livespec) | Treats spec-to-implementation gaps and implementation-to-spec drift as distinct flows. | Let a discrepancy lead to a code change, a spec change or an explicit decision to leave behavior open. |
| [Jaunt](https://jaunt.ing/) | [Dependency-aware generation](https://jaunt.ing/docs/concepts/how-jaunt-works/) from local intent. [Contract mode](https://jaunt.ing/docs/guides/contract-mode/) can also keep handwritten TypeScript and derive Vitest checks. | Keep local intent, decomposable work and validation. `jibe` begins with two revisions and can produce a review question before anyone writes a generation spec. |

Use a traceability tool when the primary question is whether approved requirements have implementations and tests. Use a differential run when the immediate question is which call changed. Both questions can point to the same behavior ID.

## Authoring and navigation

- [TypeScript compiler API](https://github.com/microsoft/TypeScript/wiki/Using-the-Compiler-API) and [Node's TypeScript support](https://nodejs.org/api/typescript.html) explain the distinction between understanding a project and executing erasable TypeScript. See [the index](../src/index.ts), [the probe runner](../src/replay.ts) and [the native cross-check](../examples/native.mjs) for the three roles in this project.
- [Tree-sitter queries](https://tree-sitter.github.io/tree-sitter/using-parsers/queries/) match syntax patterns. They are useful for finding declarations, comments and example shapes across languages. Import ownership and runtime calls need additional evidence.
- [TypeScript content mappers](https://www.typescriptlang.org/docs/handbook/content-mappers/introduction.html) and the [implementation guide](https://www.typescriptlang.org/docs/handbook/content-mappers/implementation.html) describe virtual representations and source mappings for embedded code. This is an option for future Markdown or MDX authoring. It is outside the [pinned compiler](../package.json) used here.

See [how these ideas fit together](design.md) and [which experiments would change our minds](evaluation.md).
