/** Location and per-tool sizes of the shared Linux image served from R2. */
export const UNKERNEL_IMAGE = '/models/unkernel/gwt-1.erofs';

/** The Dockerfile Build image (buildah, curl and the build and run drivers), booted by the `docker` engine profile. */
export const UNKERNEL_DOCKER_IMAGE = '/models/unkernel/gwt-docker-2.erofs';

/**
 * Approximate MB a tool fetches on first use (Range reads of the image), keyed by
 * tool id. Copied verbatim from `firstUseMB` in scripts/unkernel/out/gwt-1.json,
 * produced by `scripts/unkernel/check-image.mjs`.
 */
export const FIRST_USE_MB: Record<string, number> = {
  'linux-terminal': 1.2,
  'document-convert': 62.6,
  'pdf-to-pdfa': 12.9,
  'pdf-compress': 12.9,
  'raw-to-image': 3.5,
  'image-convert': 3.5,
  'zip': 3.4,
  'archive-extract': 3.4,
  'code-scratchpad': 3.3,
  'font-convert': 9.9,
  'gpg-tool': 2.5,
  'openssl-tool': 3.9,
  'ssh-keygen': 3.3,
  'esp-flasher': 10.4,
  'arduino-uploader': 3.1,
  'adb-fastboot': 5.9,
  // Measured on gwt-docker-2.erofs (check-docker.mjs): boot plus the first build.
  'dockerfile-build': 21.2,
};
