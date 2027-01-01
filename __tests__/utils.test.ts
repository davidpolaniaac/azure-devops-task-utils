import { afterEach, describe, expect, it, vi } from 'vitest';
import { banner, heading } from '../src/utils';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('banner', () => {
  it('should display a banner with the given title', () => {
    const mockTitle = 'Test Banner';
    const expectedOutput = [
      '',
      '=======================================',
      '\tTest Banner',
      '=======================================',
      ''
    ];

    const consoleOutput: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((...args) => {
      consoleOutput.push(args.join(' '));
    });

    banner(mockTitle);

    expect(consoleOutput).toEqual(expectedOutput);
  });
});

describe('heading', () => {
  it('should display a heading with the given title', () => {
    const mockTitle = 'Test Heading';
    const expectedOutput = ['', '> Test Heading'];

    const consoleOutput: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((...args) => {
      consoleOutput.push(args.join(' '));
    });

    heading(mockTitle);

    expect(consoleOutput).toEqual(expectedOutput);
  });
});
