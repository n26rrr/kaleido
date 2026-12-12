# Code signing policy

**Today, Kaleido's installer isn't code-signed**, so Windows may warn about an unknown publisher. Kaleido is applying to [SignPath Foundation](https://signpath.org) for a certificate, with free code signing provided by [SignPath.io](https://signpath.io). This page will say so once that's approved.

Updates are already protected separately: each one is signed with Kaleido's own update key, and the app refuses any update whose signature doesn't match.

## How releases are made

- Every release is built by [GitHub Actions](.github/workflows/release.yml) from a version tag in this repository, never on someone's own computer.
- The type checks and tests must pass before anything is published.
- Only files built from this repository's source code are released.

## Who does what

| Role | Who |
|---|---|
| Authors and reviewers | [@n26rrr](https://github.com/n26rrr) |
| Approves releases | [@n26rrr](https://github.com/n26rrr) |

Changes from anyone else go through a pull request and are reviewed before they're merged.

## Privacy

See the [privacy policy](PRIVACY.md) for what Kaleido sends, and to whom.

Something wrong with a release? [Report it](https://github.com/n26rrr/kaleido/issues).
