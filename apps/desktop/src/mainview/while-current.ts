/**
 * Applies a request's outcome only while its owner is current. Return the
 * result from an effect so a superseded or disposed request is discarded.
 */
export function whileCurrent<T>(
  request: Promise<T>,
  apply: (value: T) => void,
  fail: (error: unknown) => void = () => {},
) {
  let live = true;
  void request
    .then((value) => {
      if (live) apply(value);
    })
    .catch((error) => {
      if (live) fail(error);
    });
  return () => {
    live = false;
  };
}
