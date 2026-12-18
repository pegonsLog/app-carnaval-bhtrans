import { inject } from '@angular/core';
import { Router, CanActivateFn } from '@angular/router';
import { AuthService } from '../services/auth.service';

/** Quem pode editar os dados dos blocos: administrador e operador. */
export const editorGuard: CanActivateFn = () => {
    const authService = inject(AuthService);
    const router = inject(Router);
    if (authService.podeEditar) {
        return true;
    }
    router.navigate([authService.isLogado ? '/home' : '/login']);
    return false;
};
