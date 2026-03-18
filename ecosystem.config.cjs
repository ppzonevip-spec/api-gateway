module.exports = {
  apps: [
    {
      name: 'portal-api',
      script: 'apps/portal-api/dist/index.js',
      instances: 1,
      exec_mode: 'fork',
      env_production: {
        NODE_ENV: 'production',
        PORT: 4000,
      },
    },
    {
      name: 'gateway-proxy',
      script: 'apps/gateway-proxy/dist/index.js',
      instances: 2,
      exec_mode: 'cluster',
      env_production: {
        NODE_ENV: 'production',
        PORT: 4001,
      },
    },
    {
      name: 'portal',
      script: 'node_modules/.bin/next',
      args: 'start -p 3000',
      cwd: 'apps/portal',
      instances: 1,
      exec_mode: 'fork',
      env_production: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
    },
  ],
}
