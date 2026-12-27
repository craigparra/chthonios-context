# Release

The npm package `@chthonios/context` and the Docker image `chthonios/context-eval` share a version. Publish the image
first, because an installer expects to find its matching image. On a running deployment the order is the reverse:
[upgrade the pack, then the eval image](../deploy/README.md#upgrade-eval).

Versions are pre-release: `0.<major>.<minor>`, published under npm's `next` tag.

## Before you begin

You need Docker, Node.js 20 or later and the [Python environment](change-a-vocabulary.md#before-you-begin). You
also need write access to the npm package and permission to run workflows in this repository.

The workflow signs in to Docker Hub with the Actions variable `DOCKERHUB_USERNAME` and the secret `DOCKERHUB_TOKEN`.

## 1. Set the version

The bundle records the commit it is built from, so commit the version before you build.

```bash
version=0.1.7
(cd installer && npm version "$version" --no-git-tag-version)
git add installer/package.json installer/package-lock.json
git commit -m "chore(release): $version"
```

## 2. Build and test

```bash
installer/scripts/release.sh "$version"
```

The script validates the profiles, builds the bundle, runs the unit and integration tests and builds the eval image. The
integration tests start a disposable server and take about 10 minutes. Nothing is published.

To rehearse without the integration tests, set `SKIP_IT=1`.

When everything passes, push the commit to `main`. If you change a file that the pack contains, commit it and build again.

## 3. Publish the eval image

On GitHub, run the **Publish eval image** workflow on `main`. Select **Also publish the installer version and latest**.

> Check the version in `installer/package.json` first. Running the workflow again with the same version replaces the
> published image.

The workflow tests eval and builds the image for AMD64 and ARM64. It publishes these tags.

| Run | Tags |
|-----|------|
| A release | `<version>`, `latest`, `sha-<commit>` |
| A push to `main` that changes eval, `installer/package.json` or the workflow | `unstable`, `sha-<commit>` |

When it finishes, check that both platforms are listed.

```bash
docker buildx imagetools inspect "chthonios/context-eval:$version"
```

## 4. Publish the npm package

Use the checkout that you tested.

```bash
npm login
installer/scripts/publish.sh publish
```

The script checks the bundle, publishes it under `next`, points `latest` at the same version and waits until npm serves
both. npm may ask for a one-time code twice. To repeat only the last check, run `installer/scripts/publish.sh verify`.

## If something goes wrong

| You see | Do |
|---------|----|
| `Profile validation failed` | Create the [Python environment](change-a-vocabulary.md#before-you-begin), then read the messages above it |
| `version must be 0.major.minor` | Use a version that starts with `0.` |
| `latest did not move` | The version is published. Run the `npm dist-tag` command that the script prints, then `publish.sh verify` |
| `Could not verify ... under next and latest` | Wait, then run `publish.sh verify` again |
