import React from 'react';
import { createRoot } from 'react-dom/client';
import { FileRouter } from '@instinct/files';
import { App } from './App';
import './style.css';

// اللعبة بتاخد الشاشة كلها: بنطلب من الملف يفتحها full-screen عشان الإطار يبقى بطول الشاشة
if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-instinct-full-screen', '');
}

createRoot(document.getElementById('root')!).render(<FileRouter><App /></FileRouter>);
