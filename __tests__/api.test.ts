import * as azureApi from 'azure-devops-node-api';
import type { ConnectionData } from 'azure-devops-node-api/interfaces/LocationsInterfaces';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createWebApi, setReleaseVariableFromApi, testConnection } from '../src/api';

vi.mock('azure-devops-node-api');

beforeEach(() => {
  vi.clearAllMocks();
});

describe('testConnection', () => {
  it('should return connection data', async () => {
    const mockName = 'John Doe';
    const mockConnData: ConnectionData = {
      authenticatedUser: {
        providerDisplayName: mockName
      }
    };
    const mockWebApi: any = {
      connect: vi.fn(() => Promise.resolve(mockConnData))
    };

    const logSpy = vi.spyOn(global.console, 'log').mockImplementation(() => undefined);

    const result = await testConnection(mockWebApi);

    expect(mockWebApi.connect).toHaveBeenCalled();
    expect(result).toBe(mockConnData);
    expect(logSpy).toHaveBeenCalledWith(`Hello ${mockName}`);
    logSpy.mockRestore();
  });
});

describe('createWebApi', () => {
  it('should create a WebApi instance', () => {
    const mockServerUrl = 'https://example.com';
    const mockToken = 'mock-token';
    const mockAuthHandler: any = vi.fn();

    const handler = vi.spyOn(azureApi, 'getHandlerFromToken').mockImplementation(() => mockAuthHandler);

    const result = createWebApi(mockServerUrl, mockToken, {});

    expect(handler).toHaveBeenCalledWith(mockToken);
    expect(result).toBeInstanceOf(azureApi.WebApi);
  });

  it('should throw an error if WebApi initialization fails', () => {
    const mockError = new Error('WebApi initialization failed');
    const mockServerUrl = 'https://example.com';
    const mockToken = 'mock-token';

    const handler = vi.spyOn(azureApi, 'getHandlerFromToken').mockImplementation(() => {
      throw mockError;
    });

    expect(() => createWebApi(mockServerUrl, mockToken, {})).toThrow(mockError.message);
    expect(handler).toHaveBeenCalledWith(mockToken);
  });
});

describe('setReleaseVariableFromApi', () => {
  it('should update release variable and return the updated release', async () => {
    const mockProject = 'project';
    const mockReleaseId = 1;
    const mockVariableName = 'variableName';
    const mockConfigurationVariable = { value: 'mock-value' };
    const mockRelease = {
      variables: {
        [mockVariableName]: {}
      }
    };
    const mockReleaseApi = {
      getRelease: vi.fn(() => Promise.resolve(mockRelease)),
      updateRelease: vi.fn(() => Promise.resolve(mockRelease))
    };
    const mockWebApi = {
      getReleaseApi: vi.fn(() => Promise.resolve(mockReleaseApi))
    };

    const result = await setReleaseVariableFromApi(
      mockWebApi as any,
      mockProject,
      mockReleaseId,
      mockVariableName,
      mockConfigurationVariable
    );

    expect(mockWebApi.getReleaseApi).toHaveBeenCalled();
    expect(mockReleaseApi.getRelease).toHaveBeenCalledWith(mockProject, mockReleaseId);
    expect(mockRelease.variables[mockVariableName]).toBe(mockConfigurationVariable);
    expect(mockReleaseApi.updateRelease).toHaveBeenCalledWith(mockRelease, mockProject, mockReleaseId);
    expect(result).toBe(mockRelease);
  });

  it('should throw an error if variables is undefined', async () => {
    const mockProject = 'project';
    const mockReleaseId = 1;
    const mockVariableName = 'variableName';
    const mockConfigurationVariable = { value: 'mock-value' };
    const mockRelease = {};
    const mockReleaseApi = {
      getRelease: vi.fn(() => Promise.resolve(mockRelease))
    };
    const mockWebApi = {
      getReleaseApi: vi.fn(() => Promise.resolve(mockReleaseApi))
    };

    await expect(
      setReleaseVariableFromApi(
        mockWebApi as any,
        mockProject,
        mockReleaseId,
        mockVariableName,
        mockConfigurationVariable
      )
    ).rejects.toThrow('Variables is undefined');

    expect(mockWebApi.getReleaseApi).toHaveBeenCalled();
    expect(mockReleaseApi.getRelease).toHaveBeenCalledWith(mockProject, mockReleaseId);
  });

  it('should throw an error if release API throws an error', async () => {
    const mockProject = 'project';
    const mockReleaseId = 1;
    const mockVariableName = 'variableName';
    const mockConfigurationVariable = { value: 'mock-value' };
    const mockError = new Error('Release API error');
    const mockReleaseApi = {
      getRelease: vi.fn(() => Promise.reject(mockError))
    };
    const mockWebApi = {
      getReleaseApi: vi.fn(() => Promise.resolve(mockReleaseApi))
    };

    await expect(
      setReleaseVariableFromApi(
        mockWebApi as any,
        mockProject,
        mockReleaseId,
        mockVariableName,
        mockConfigurationVariable
      )
    ).rejects.toThrow(mockError.message);

    expect(mockWebApi.getReleaseApi).toHaveBeenCalled();
    expect(mockReleaseApi.getRelease).toHaveBeenCalledWith(mockProject, mockReleaseId);
  });
});
