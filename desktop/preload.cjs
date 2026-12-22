const { contextBridge } = require('electron');
contextBridge.exposeInMainWorld('rtbDesktop', { server: process.argv.find((a) => a.startsWith('--rtb-server='))?.slice(13) });
