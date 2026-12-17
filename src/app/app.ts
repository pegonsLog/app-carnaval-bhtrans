import { Component, signal } from '@angular/core';
import { RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { CommonModule } from '@angular/common';
import { HeaderComponent } from './components/header/header';
import { filter } from 'rxjs';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, HeaderComponent, CommonModule],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  protected readonly title = signal('app-carnaval-bhtrans');
  mostrarHeader = true;

  constructor(private router: Router) {
    this.router.events
      .pipe(filter(event => event instanceof NavigationEnd))
      .subscribe((event: NavigationEnd) => {
        const url = event.urlAfterRedirects;
        // Esconde header no login, página pública e páginas de busca/mapa (que têm header próprio)
        const paginasSemHeader = ['/login', '/busca-bloco', '/busca-regional', '/busca-data', '/mapa'];
        // Editor de croquis (/croquis/:blocoId/:croquiId) ocupa a tela inteira
        const editorCroqui = /^\/croquis\/[^/]+\/[^/?#]+/.test(url);
        this.mostrarHeader = !url.startsWith('/consulta') && !editorCroqui && !paginasSemHeader.some(p => url.startsWith(p));
      });
  }
}
