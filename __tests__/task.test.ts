import type { ConfigurationVariableValue, Release } from 'azure-devops-node-api/interfaces/ReleaseInterfaces';
import { getVariable, setVariable } from 'azure-pipelines-task-lib';
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import { createWebApi, setReleaseVariableFromApi } from '../src/api';
import { getProject, getVariableRequired, getWebApi, isVariable, setReleaseVariable } from '../src/task';

vi.mock('azure-pipelines-task-lib');
vi.mock('../src/api');

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('isVariable', () => {
  it('should return true if the variable exists', () => {
    const mockVariableName = 'VAR_NAME';
    (getVariable as Mock).mockReturnValue('some value');

    const result = isVariable(mockVariableName);

    expect(getVariable).toHaveBeenCalledWith(mockVariableName);
    expect(result).toBe(true);
  });

  it('should return false if the variable does not exist', () => {
    const mockVariableName = 'VAR_NAME';
    (getVariable as Mock).mockReturnValue(undefined);

    const result = isVariable(mockVariableName);

    expect(getVariable).toHaveBeenCalledWith(mockVariableName);
    expect(result).toBe(false);
  });
});

describe('getVariableRequired', () => {
  it('should return the variable value if it exists', () => {
    const mockVariableName = 'VAR_NAME';
    const mockVariableValue = 'some value';
    (getVariable as Mock).mockReturnValue(mockVariableValue);
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const result = getVariableRequired(mockVariableName);

    expect(getVariable).toHaveBeenCalledWith(mockVariableName);
    expect(logSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
    expect(result).toBe(mockVariableValue);
  });

  it('should log an error and throw an error if the variable does not exist', () => {
    const mockVariableName = 'VAR_NAME';
    (getVariable as Mock).mockReturnValue(undefined);
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(() => getVariableRequired(mockVariableName)).toThrow('Variable required: VAR_NAME');
    expect(getVariable).toHaveBeenCalledWith(mockVariableName);
    expect(logSpy).toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalled();
  });

  it('should log a custom message if provided and the variable does not exist', () => {
    const mockVariableName = 'VAR_NAME';
    const mockCustomMessage = 'Custom message';
    (getVariable as Mock).mockReturnValue(undefined);
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(() => getVariableRequired(mockVariableName, mockCustomMessage)).toThrow('Variable required: VAR_NAME');
    expect(getVariable).toHaveBeenCalledWith(mockVariableName);
    expect(logSpy).toHaveBeenCalledWith(mockCustomMessage);
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('getProject', () => {
  it('should return the project ID', () => {
    const mockProjectId = 'PROJECT_ID';
    (getVariable as Mock).mockReturnValue(mockProjectId);

    const result = getProject();

    expect(getVariable).toHaveBeenCalledWith('SYSTEM_TEAMPROJECTID');
    expect(result).toBe(mockProjectId);
  });
});

describe('getWebApi', () => {
  it('should create a WebApi instance', () => {
    const mock = 'mock-string';
    (getVariable as Mock).mockReturnValue(mock);
    (createWebApi as Mock).mockReturnValue('mock-web-api');

    const result = getWebApi({});

    expect(getVariable).toHaveBeenCalledWith('SYSTEM_TEAMFOUNDATIONCOLLECTIONURI');
    expect(createWebApi).toHaveBeenCalledWith(mock, mock, {});
    expect(result).toBe('mock-web-api');
  });
});

describe('setReleaseVariable', () => {
  it('should set the release variable and return the updated release', async () => {
    const mockReleaseId = 1;
    const mockVariableName = 'VAR_NAME';
    const mockVariableValue = 'some value';
    const mockProject = 'PROJECT_ID';
    const mockConfigurationVariable: ConfigurationVariableValue = {
      allowOverride: true,
      isSecret: false,
      value: mockVariableValue
    };
    const mockRelease: Release = {
      variables: {
        [mockVariableName]: {}
      }
    };
    (createWebApi as Mock).mockReturnValue('mock-web-api');
    (getVariable as Mock).mockReturnValue(mockProject);
    (setVariable as Mock).mockReturnValue(undefined);
    (setReleaseVariableFromApi as Mock).mockReturnValue(mockRelease);

    const result = await setReleaseVariable(mockReleaseId, mockVariableName, mockVariableValue);

    expect(createWebApi).toHaveBeenCalled();
    expect(getVariable).toHaveBeenCalled();
    expect(setVariable).toHaveBeenCalledWith(mockVariableName, mockVariableValue, false);
    expect(setReleaseVariableFromApi).toHaveBeenCalledWith(
      'mock-web-api',
      mockProject,
      mockReleaseId,
      mockVariableName,
      mockConfigurationVariable
    );
    expect(result).toBe(mockRelease);
  });

  it('should throw an error if an exception occurs', async () => {
    const mockReleaseId = 1;
    const mockVariableName = 'VAR_NAME';
    const mockVariableValue = 'some value';
    const mockError = new Error('Error setting release variable');
    (createWebApi as Mock).mockReturnValue('mock-web-api');
    (getVariable as Mock).mockReturnValue('PROJECT_ID');
    (setVariable as Mock).mockReturnValue(undefined);
    (setReleaseVariableFromApi as Mock).mockRejectedValue(mockError);

    await expect(setReleaseVariable(mockReleaseId, mockVariableName, mockVariableValue)).rejects.toThrow(
      mockError.message
    );

    expect(createWebApi).toHaveBeenCalled();
    expect(getVariable).toHaveBeenCalled();
    expect(setVariable).toHaveBeenCalledWith(mockVariableName, mockVariableValue, false);
    expect(setReleaseVariableFromApi).toHaveBeenCalledWith(
      'mock-web-api',
      'PROJECT_ID',
      mockReleaseId,
      mockVariableName,
      {
        allowOverride: true,
        isSecret: false,
        value: mockVariableValue
      }
    );
  });
});
