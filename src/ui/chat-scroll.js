export function shouldAutoScrollToLatest(scrollTop, clientHeight, scrollHeight, threshold = 96) {
  const distanceFromLatest = scrollHeight - clientHeight - scrollTop;
  return !Number.isFinite(distanceFromLatest) || distanceFromLatest <= threshold;
}
