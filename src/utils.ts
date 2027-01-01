export { type RetryOptions, type RetryPromiseOptions, retryFunction, retryPromise } from './retry';

export function banner(title: string): void {
  console.log();
  console.log('=======================================');
  console.log(`\t${title}`);
  console.log('=======================================');
  console.log();
}

export function heading(title: string): void {
  console.log();
  console.log(`> ${title}`);
}
