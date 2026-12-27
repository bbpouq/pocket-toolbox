# No runtime dependencies and no build step

The site ships the same plain JavaScript modules that are in the repo. That meant writing the MD5 and QR code logic by hand instead of installing libraries. In return the app can't break from an outdated package, nothing third-party runs on what people paste, and any static host can serve it.
