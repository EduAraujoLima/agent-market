import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./features/home/home').then(m => m.Home) },
  { path: 'lista/:id', loadComponent: () => import('./features/list-detail/list-detail').then(m => m.ListDetail) },
  { path: 'nova', loadComponent: () => import('./features/new-list/new-list').then(m => m.NewList) },
  { path: 'modelos', loadComponent: () => import('./features/templates/templates').then(m => m.Templates) },
  { path: 'modelos/:id', loadComponent: () => import('./features/template-editor/template-editor').then(m => m.TemplateEditor) },
  { path: 'historico', loadComponent: () => import('./features/history/history').then(m => m.History) },
  { path: 'config', loadComponent: () => import('./features/settings/settings').then(m => m.Settings) },
  { path: '**', redirectTo: '' },
];
