import { isDeepStrictEqual } from 'node:util';
import assert from 'node:assert/strict';

// Azure exports the deployed ARM template without Bicep's compiler metadata.
function definition(template) {
  assert.ok(template?.resources?.length && template.parameters?.containerAppsEnvironmentName, 'Incomplete platform template');
  const { metadata, ...rest } = structuredClone(template);
  // ARM capitalizes declaration types such as "String". Keep parameter
  // names, literal values and resource properties case-sensitive.
  for (const group of [rest.parameters, rest.outputs]) {
    for (const field of Object.values(group ?? {})) field.type = field.type.toLowerCase();
  }
  const { _generator, ...other } = metadata ?? {};
  return Object.keys(other).length ? { ...rest, metadata: other } : rest;
}

const region = name => name?.toLowerCase().replaceAll(' ', '');

export async function platformPlan({ read, group, name, force = false }) {
  assert.match(group, /^[a-z0-9-]+$/);
  assert.match(name, /^[a-z0-9-]+$/);
  if (force) return { provision: true, reason: 'manual maintenance' };

  const target = ['--resource-group', group, '--name', 'container-apps-platform'];
  const deployment = await read('deployment', 'group', 'show', ...target,
    '--query', '{state:properties.provisioningState,name:properties.parameters.containerAppsEnvironmentName.value,location:properties.parameters.location.value}');
  assert.equal(deployment.state, 'Succeeded', 'Inspect the last platform deployment before proceeding');
  assert.equal(deployment.name, name, 'Unexpected platform target, inspect before provisioning');
  const [desired, deployed] = await Promise.all([
    read('bicep', 'build', '--file', 'infra/azure/container-apps-platform.bicep', '--stdout'),
    read('deployment', 'group', 'export', ...target),
  ]);
  if (!isDeepStrictEqual(definition(desired), definition(deployed))) {
    return { provision: true, reason: 'platform template changed' };
  }

  const [env, logs] = await Promise.all([
    read('containerapp', 'env', 'show', '--resource-group', group, '--name', name, '--query',
      '{state:properties.provisioningState,destination:properties.appLogsConfiguration.destination,workspace:properties.appLogsConfiguration.logAnalyticsConfiguration.customerId,location:location}'),
    read('monitor', 'log-analytics', 'workspace', 'show', '--resource-group', group, '--name', name + '-logs', '--query',
      '{state:provisioningState,workspace:customerId,sku:sku.name,retention:retentionInDays,access:features.enableLogAccessUsingOnlyResourcePermissions,location:location}'),
  ]);
  assert.equal(env.state, 'Succeeded', 'Container Apps environment is not ready');
  assert.equal(logs.state, 'Succeeded', 'Log Analytics workspace is not ready');
  assert.ok(env.workspace && env.destination === 'log-analytics' && env.workspace === logs.workspace,
    'Unexpected logging destination, inspect before provisioning');
  assert.ok(region(env.location) && region(env.location) === region(logs.location)
    && (!deployment.location || region(deployment.location) === region(env.location)), 'Platform location mismatch');
  const workspace = desired.resources.find(resource => resource.type === 'Microsoft.OperationalInsights/workspaces')?.properties;
  assert.ok(workspace?.retentionInDays && workspace.sku?.name && typeof workspace.features?.enableLogAccessUsingOnlyResourcePermissions === 'boolean',
    'Review workspace expectations for this template');
  assert.ok(workspace.retentionInDays === logs.retention && workspace.sku.name === logs.sku
    && workspace.features.enableLogAccessUsingOnlyResourcePermissions === logs.access, 'Workspace configuration drift, inspect before provisioning');
  return { provision: false, reason: 'template unchanged and platform ready' };
}
