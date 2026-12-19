# Release

The npm package `@chthonios/context` and the Docker image `chthonios/context-eval` share a version. Publish the image
first, because an installer expects to find its matching image.

Versions are pre-release: `0.<major>.<minor>`, published under npm's `next` tag.

## Before you begin

You need Docker, Node.js 20 or later and the [Python environment](change-a-vocabulary.md#before-you-begin). You
also need write access to the npm package and permission to run workflows in this repository.

The workflow signs in to Docker Hub with the Actions variable `DOCKERHUB_USERNAME` and the secret `DOCKERHUB_TOKEN`.

## 1. Build and test

```bash
version=0.1.6
installer/scripts/release.sh "$version"
```

The script validates the profiles, sets the version, builds the bundle, runs the unit and integration tests and builds
the eval image. The integration tests start a disposable server and take about 20 minutes. Nothing is published.

To rehearse without the integration tests, set `SKIP_IT=1`.

## 2. Commit

Commit `installer/package.json`, `installer/package-lock.json` and any eval changes. Push them to `main`.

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

The script checks the bundle, publishes it under `next` and waits until npm serves the new version. To repeat only that
last check, run `installer/scripts/publish.sh verify`.

## If something goes wrong

| You see | Do |
|---------|----|
| `Profile validation failed` | Create the [Python environment](change-a-vocabulary.md#before-you-begin), then read the messages above it |
| `version must be 0.major.minor` | Use a version that starts with `0.` |
| `Could not verify ... under next` | Wait, then run `publish.sh verify` again |
