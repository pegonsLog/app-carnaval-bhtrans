import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';
import { editorGuard } from './guards/editor.guard';

// Telas carregadas sob demanda: o celular só baixa o código da tela aberta.
// A primeira tela é o login; a consulta pública (/consulta) não exige login.
export const routes: Routes = [
    {
        path: '',
        redirectTo: 'login',
        pathMatch: 'full'
    },
    {
        // Consulta pública: fora da área restrita pelo login
        path: 'consulta',
        loadComponent: () => import('./pages/acesso-publico/acesso-publico').then(m => m.AcessoPublicoComponent)
    },
    {
        path: 'login',
        loadComponent: () => import('./pages/login/login').then(m => m.LoginComponent)
    },
    {
        path: 'admin',
        loadComponent: () => import('./components/blocos-list/blocos-list').then(m => m.BlocosListComponent),
        canActivate: [authGuard]
    },
    {
        path: 'admin/blocos',
        loadComponent: () => import('./components/blocos-admin/blocos-admin').then(m => m.BlocosAdminComponent),
        canActivate: [authGuard]
    },
    {
        path: 'home',
        loadComponent: () => import('./pages/home/home').then(m => m.HomeComponent),
        canActivate: [authGuard]
    },
    {
        path: 'importar',
        loadComponent: () => import('./components/excel-upload/excel-upload').then(m => m.ExcelUploadComponent),
        canActivate: [authGuard]
    },
    {
        path: 'blocos',
        redirectTo: 'consulta',
        pathMatch: 'full'
    },
    {
        path: 'capas',
        loadComponent: () => import('./components/capas/capas').then(m => m.CapasComponent),
        canActivate: [authGuard]
    },
    {
        path: 'documento/:id',
        loadComponent: () => import('./pages/documento-bloco/documento-bloco').then(m => m.DocumentoBlocoComponent)
    },
    {
        // Ordem de Serviço de sinalização do bloco (modelo do RPA do Carnaval 2027)
        path: 'ordem-servico/:id',
        loadComponent: () => import('./pages/ordem-servico/ordem-servico').then(m => m.OrdemServicoComponent),
        canActivate: [authGuard]
    },
    {
        path: 'usuarios',
        loadComponent: () => import('./pages/usuarios/usuarios-list/usuarios-list').then(m => m.UsuariosListComponent),
        canActivate: [authGuard]
    },
    {
        path: 'usuarios/novo',
        loadComponent: () => import('./pages/usuarios/usuario-form/usuario-form').then(m => m.UsuarioFormComponent),
        canActivate: [authGuard]
    },
    {
        path: 'usuarios/editar/:id',
        loadComponent: () => import('./pages/usuarios/usuario-form/usuario-form').then(m => m.UsuarioFormComponent),
        canActivate: [authGuard]
    },
    {
        path: 'menu',
        loadComponent: () => import('./components/menu/menu').then(m => m.MenuComponent),
        canActivate: [authGuard]
    },
    {
        path: 'busca-bloco',
        loadComponent: () => import('./pages/busca-bloco/busca-bloco').then(m => m.BuscaBlocoComponent)
    },
    {
        path: 'busca-regional',
        loadComponent: () => import('./pages/busca-regional/busca-regional').then(m => m.BuscaRegionalComponent)
    },
    {
        path: 'busca-data',
        loadComponent: () => import('./pages/busca-data/busca-data').then(m => m.BuscaDataComponent)
    },
    {
        path: 'busca-livre',
        loadComponent: () => import('./pages/busca-livre/busca-livre').then(m => m.BuscaLivreComponent)
    },
    {
        path: 'busca-linha',
        loadComponent: () => import('./pages/busca-linha/busca-linha').then(m => m.BuscaLinhaComponent)
    },
    {
        path: 'mapa',
        loadComponent: () => import('./pages/mapa/mapa').then(m => m.MapaComponent)
    },
    {
        path: 'linhas-tc',
        loadComponent: () => import('./components/linha-tc-list/linha-tc-list').then(m => m.LinhaTcListComponent),
        canActivate: [authGuard]
    },
    {
        path: 'linhas-tc/importar',
        loadComponent: () => import('./components/linha-tc-upload/linha-tc-upload').then(m => m.LinhaTcUploadComponent),
        canActivate: [authGuard]
    },
    {
        path: 'croquis/:blocoId',
        loadComponent: () => import('./pages/croquis-bloco/croquis-bloco').then(m => m.CroquisBlocoComponent),
        canActivate: [editorGuard]
    },
    {
        // Editor de croquis (cópia do app croquis-bh), carregado só quando aberto
        path: 'croquis/:blocoId/:croquiId',
        loadComponent: () =>
            import('./pages/croqui-editor-page/croqui-editor-page').then(m => m.CroquiEditorPageComponent),
        canActivate: [editorGuard],
        canDeactivate: [(page: { podeSair(): boolean }) => page.podeSair()]
    },
    {
        path: '**',
        redirectTo: 'login'
    }
];
