// Compile this to false in production; test saves never touch normal gameplay saves.
export const QA_MODE=__CT4_QA_BUILD__&&new URLSearchParams(location.search).get('qa')==='1';
export const saveKey=(key)=>QA_MODE?'ct4.qa.'+key:key;
