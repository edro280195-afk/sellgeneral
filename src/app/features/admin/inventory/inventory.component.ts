import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { ToastService } from '../../../core/services/toast.service';
import { InventoryBoxDto, InventoryBoxSummaryDto, InventoryItemDto, LabelTemplateKind } from '../../../core/models';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { UniversalPrintModalComponent } from '../../../shared/components/universal-print-modal/universal-print-modal.component';

@Component({
    selector: 'app-inventory',
    standalone: true,
    imports: [CommonModule, FormsModule, RouterLink, AppIconComponent, UniversalPrintModalComponent],
    template: `
        <div class="inventory-page">
            @if (!boxId()) {
                <header class="page-header">
                    <div class="page-title-group">
                        <div class="icon-tile" aria-hidden="true">
                            <app-icon name="box" [size]="22" />
                        </div>
                        <div>
                            <span class="eyebrow">Operación · Neni's App</span>
                            <h1>Bodega inteligente</h1>
                            <p>Controla existencias, ubicaciones y etiquetas desde cualquier dispositivo.</p>
                        </div>
                    </div>
                    <button class="primary-button" type="button" (click)="showCreate.set(!showCreate())">
                        <app-icon name="plus" [size]="16" /> Nueva caja
                    </button>
                </header>

                @if (showCreate()) {
                    <section class="create-panel card">
                        <div class="panel-heading">
                            <div>
                                <span class="section-kicker">Nueva ubicación</span>
                                <h2>Organiza una caja</h2>
                            </div>
                            <button class="icon-button" type="button" (click)="showCreate.set(false)" aria-label="Cerrar">
                                <app-icon name="x" [size]="18" />
                            </button>
                        </div>
                        <div class="form-grid">
                            <label>Código<input [(ngModel)]="newBox.code" placeholder="B-01" maxlength="30"></label>
                            <label>Nombre<input [(ngModel)]="newBox.name" placeholder="Blusas y tops" maxlength="120"></label>
                            <label>Ubicación<input [(ngModel)]="newBox.location" placeholder="Estante A · Nivel 2" maxlength="200"></label>
                        </div>
                        <div class="panel-actions">
                            <button class="ghost-button" type="button" (click)="showCreate.set(false)">Cancelar</button>
                            <button class="primary-button" type="button" [disabled]="saving()" (click)="createBox()">
                                {{ saving() ? 'Guardando…' : 'Guardar caja' }}
                            </button>
                        </div>
                    </section>
                }

                <section class="stat-grid">
                    <article class="stat-card stat-card--pink">
                        <span class="icon-tile icon-tile-sm"><app-icon name="box" [size]="18" /></span>
                        <div><strong>{{ boxes().length }}</strong><small>Cajas activas</small></div>
                    </article>
                    <article class="stat-card stat-card--lavender">
                        <span class="icon-tile icon-tile-sm icon-tile-violet"><app-icon name="layers" [size]="18" /></span>
                        <div><strong>{{ totalUnits() }}</strong><small>Unidades registradas</small></div>
                    </article>
                    <article class="stat-card stat-card--peach">
                        <span class="icon-tile icon-tile-sm icon-tile-amber"><app-icon name="tag" [size]="18" /></span>
                        <div><strong>{{ totalArticleTypes() }}</strong><small>Artículos distintos</small></div>
                    </article>
                </section>

                <section class="toolbar card">
                    <div class="search-field">
                        <app-icon name="search" [size]="16" class="search-ico" />
                        <input [(ngModel)]="search" (keyup.enter)="loadBoxes()" placeholder="Busca por caja, artículo o código…">
                        <button type="button" (click)="loadBoxes()">Buscar</button>
                    </div>
                    <span class="toolbar-note">{{ boxes().length }} ubicaciones visibles</span>
                </section>

                @if (loading()) {
                    <div class="box-grid"><div class="skeleton card" *ngFor="let item of [1,2,3]"></div></div>
                } @else if (boxes().length) {
                    <section class="box-grid">
                        @for (box of boxes(); track box.id) {
                            <a class="box-card card" [routerLink]="['/admin/inventory', box.id]">
                                <div class="box-card-top">
                                    <span class="box-code">{{ box.code }}</span>
                                    <span class="nfc-badge" [class.bound]="box.isNfcBound">{{ box.isNfcBound ? 'NFC listo' : 'Sin NFC' }}</span>
                                </div>
                                <h2>{{ box.name }}</h2>
                                <p class="box-location">
                                    <app-icon name="map-pin" [size]="13" />
                                    <span>{{ box.location || 'Ubicación por definir' }}</span>
                                </p>
                                <div class="box-card-footer">
                                    <span><strong>{{ box.totalUnits }}</strong> unidades</span>
                                    <span><strong>{{ box.articleTypesCount }}</strong> artículos</span>
                                    <app-icon name="arrow-up-right" [size]="16" class="arrow" />
                                </div>
                            </a>
                        }
                    </section>
                } @else {
                    <section class="empty-state card">
                        <div class="empty-mark icon-tile icon-tile-lg">
                            <app-icon name="box" [size]="28" />
                        </div>
                        <h2>Aún no hay cajas registradas</h2>
                        <p>Crea tu primera ubicación para empezar a organizar tu inventario.</p>
                        <button class="primary-button" type="button" (click)="showCreate.set(true)">
                            <app-icon name="plus" [size]="16" /> Crear primera caja
                        </button>
                    </section>
                }
            } @else {
                <header class="page-header detail-header">
                    <div>
                        <a class="back-link" routerLink="/admin/inventory">
                            <app-icon name="arrow-left" [size]="15" /> Volver a inventario
                        </a>
                        <div class="page-title-group">
                            <div class="icon-tile" aria-hidden="true">
                                <app-icon name="package" [size]="22" />
                            </div>
                            <div>
                                <span class="eyebrow">Caja · {{ selectedBox()?.code }}</span>
                                <h1>{{ selectedBox()?.name || 'Detalle de caja' }}</h1>
                                <p>{{ selectedBox()?.location || 'Ubicación no definida' }}</p>
                            </div>
                        </div>
                    </div>
                    <div class="header-actions">
                        <button class="secondary-button" type="button" (click)="copyNfcLink()">
                            <app-icon name="copy" [size]="15" /> Copiar enlace NFC
                        </button>
                        <button class="primary-button" type="button" (click)="requestBoxLabel()">
                            <app-icon name="printer" [size]="15" /> Imprimir etiqueta
                        </button>
                    </div>
                </header>

                @if (loading()) { <div class="detail-loading card">Cargando caja…</div> }
                @if (selectedBox(); as box) {
                    <section class="detail-grid">
                        <div class="detail-main">
                            <article class="card items-card">
                                <div class="panel-heading">
                                    <div><span class="section-kicker">Existencias</span><h2>Artículos en esta caja</h2></div>
                                    <span class="total-pill">{{ box.totalUnits }} unidades</span>
                                </div>
                                <div class="add-item-row">
                                    <input [(ngModel)]="newItem.name" placeholder="Nombre del artículo">
                                    <input [(ngModel)]="newItem.variant" placeholder="Variante · talla · color">
                                    <input class="quantity-input" type="number" min="1" [(ngModel)]="newItem.quantity">
                                    <button class="primary-button" type="button" [disabled]="saving()" (click)="addItem()">
                                        <app-icon name="plus" [size]="15" /> Agregar
                                    </button>
                                </div>
                                @if (box.items.length) {
                                    <div class="items-list">
                                        @for (item of box.items; track item.id) {
                                            <div class="item-row">
                                                <div class="item-mark"><app-icon name="tag" [size]="16" /></div>
                                                <div class="item-info">
                                                    <strong>{{ item.name }}</strong>
                                                    <span>{{ item.variant || 'Sin variante' }} · Código {{ item.labelCode }}</span>
                                                </div>
                                                <button class="item-label-btn" type="button" (click)="requestItemLabel(item)" title="Imprimir etiqueta de código de barras" aria-label="Imprimir etiqueta de código de barras">
                                                    <app-icon name="barcode" [size]="16" />
                                                </button>
                                                <div class="quantity-control">
                                                    <button type="button" (click)="adjustItem(item, -1)" [disabled]="item.quantity < 1" aria-label="Disminuir existencia">
                                                        <app-icon name="minus" [size]="14" />
                                                    </button>
                                                    <strong>{{ item.quantity }}</strong>
                                                    <button type="button" (click)="adjustItem(item, 1)" aria-label="Aumentar existencia">
                                                        <app-icon name="plus" [size]="14" />
                                                    </button>
                                                </div>
                                            </div>
                                        }
                                    </div>
                                } @else { <div class="inline-empty">Agrega el primer artículo de esta caja.</div> }
                            </article>
                        </div>
                        <aside class="detail-aside">
                            <article class="card nfc-card">
                                <div class="nfc-symbol icon-tile"><app-icon name="radio" [size]="22" /></div>
                                <span class="section-kicker">Identidad digital</span>
                                <h2>{{ box.isNfcBound ? 'Etiqueta NFC vinculada' : 'Vincula una etiqueta NFC' }}</h2>
                                <p>Abre esta caja desde el móvil al escanear su etiqueta.</p>
                                <code>{{ box.nfcUrl }}</code>
                                <button class="secondary-button full" type="button" (click)="copyNfcLink()">
                                    <app-icon name="copy" [size]="15" /> Copiar enlace
                                </button>
                            </article>
                            <article class="card activity-card">
                                <div class="panel-heading"><div><span class="section-kicker">Trazabilidad</span><h2>Actividad reciente</h2></div></div>
                                @for (movement of box.movements.slice(0, 5); track movement.id) {
                                    <div class="movement">
                                        <span [class.negative]="movement.quantityDelta < 0">{{ movement.quantityDelta > 0 ? '+' : '' }}{{ movement.quantityDelta }}</span>
                                        <div>
                                            <strong>{{ movement.itemName || 'Movimiento' }}</strong>
                                            <small>{{ movement.note || movement.type }} · {{ movement.occurredAt | date:'d MMM, h:mm a' }}</small>
                                        </div>
                                    </div>
                                } @empty { <div class="inline-empty">Todavía no hay movimientos.</div> }
                            </article>
                        </aside>
                    </section>
                }
            }

            @if (printTarget(); as target) {
                <app-universal-print-modal
                    [kind]="target.kind"
                    [title]="target.title"
                    [inventoryTargetId]="target.id"
                    (closed)="printTarget.set(null)" />
            }
        </div>
    `,
    styles: [`
        :host { display: block; font-family: var(--font-body, 'Quicksand', sans-serif); color: var(--nenis-ink, #5a2645); }
        .inventory-page { width: 100%; max-width: 1420px; min-width: 0; margin: 0 auto; padding-bottom: 3rem; }
        .page-header { display: flex; justify-content: space-between; align-items: flex-end; gap: 1.5rem; margin: .5rem 0 1.5rem; }
        .eyebrow, .section-kicker { display: block; color: var(--brand-primary-600, #db2777); font-size: .68rem; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; }
        h1, h2, p { margin: 0; }
        h1 { margin-top: .2rem; color: var(--nenis-ink-strong, #831843); font-family: var(--font-headings, 'Quicksand', sans-serif); font-size: clamp(1.55rem, 3vw, 2.15rem); font-weight: 800; letter-spacing: -.03em; line-height: 1.15; }
        .page-header p { margin-top: .35rem; color: var(--nenis-muted, #93627e); font-size: .88rem; font-weight: 600; }
        .card { border: 1px solid var(--nenis-border, rgba(239, 190, 215, .65)); border-radius: var(--nenis-radius-card, 1.5rem); background: var(--nenis-surface, rgba(255, 252, 254, .92)); box-shadow: var(--shadow-coquette); backdrop-filter: blur(16px); }
        .primary-button, .secondary-button, .ghost-button, .item-label-btn { display: inline-flex; align-items: center; justify-content: center; gap: .45rem; border-radius: 999px; padding: .72rem 1.2rem; border: 1.5px solid transparent; font: 700 .84rem var(--font-body, 'Quicksand', sans-serif); cursor: pointer; transition: transform .18s ease, box-shadow .18s ease, background .18s ease, border-color .18s ease; }
        .primary-button { color: #fff; background: linear-gradient(135deg, #f472b6, #ec4899, #db2777); box-shadow: 0 8px 20px -8px rgba(219, 39, 119, .55); }
        .primary-button:hover { transform: translateY(-1px); box-shadow: 0 12px 24px -8px rgba(219, 39, 119, .62); }
        .primary-button:disabled { cursor: wait; opacity: .65; }
        .secondary-button { color: #9d174d; background: #fff; border-color: #f9a8d4; }
        .secondary-button:hover { background: #fdf2f8; border-color: #ec4899; }
        .ghost-button, .icon-button, .item-label-btn { color: #9d174d; background: transparent; }
        .ghost-button:hover, .item-label-btn:hover { background: #fdf2f8; }
        .item-label-btn { width: 2.25rem; height: 2.25rem; padding: 0; border-radius: .75rem; border-color: #fbcfe8; background: #fff7fb; }
        .icon-button { display: inline-flex; align-items: center; justify-content: center; width: 2.25rem; height: 2.25rem; border: 1px solid #fbcfe8; border-radius: .75rem; background: #fff; cursor: pointer; }
        .create-panel, .toolbar { padding: 1.25rem; margin-bottom: 1.15rem; }
        .panel-heading { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
        .panel-heading h2, .nfc-card h2 { color: var(--nenis-ink-strong, #831843); margin-top: .18rem; font-size: 1.05rem; font-weight: 800; letter-spacing: -.02em; }
        .form-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: .85rem; margin-top: 1.1rem; }
        label { color: #831843; font-size: .78rem; font-weight: 700; }
        input { display: block; width: 100%; margin-top: .35rem; padding: .72rem .9rem; color: #5a2645; border: 1.5px solid #fce7f3; border-radius: .9rem; outline: none; background: #fff; font: 600 .88rem var(--font-body, 'Quicksand', sans-serif); }
        input:focus { border-color: #f472b6; box-shadow: 0 0 0 4px rgba(244, 114, 182, .14); }
        .panel-actions { display: flex; justify-content: flex-end; gap: .65rem; margin-top: 1rem; }
        .stat-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; margin-bottom: 1rem; }
        .stat-card { display: flex; align-items: center; gap: .85rem; padding: 1rem 1.15rem; border-radius: 1.25rem; border: 1px solid var(--nenis-border, rgba(239, 190, 215, .65)); box-shadow: 0 8px 20px -14px rgba(178, 86, 137, .2); }
        .stat-card--pink { background: linear-gradient(135deg, #fff2f8, #ffffff); }
        .stat-card--lavender { background: linear-gradient(135deg, #f5f3ff, #ffffff); }
        .stat-card--peach { background: linear-gradient(135deg, #fffbeb, #ffffff); }
        .stat-card strong { display: block; color: var(--nenis-ink-strong, #831843); font-size: 1.4rem; line-height: 1.1; font-weight: 800; }
        .stat-card small { color: var(--nenis-muted, #93627e); font-size: .74rem; font-weight: 700; }
        .toolbar { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
        .search-field { display: flex; align-items: center; flex: 1; max-width: 650px; border: 1.5px solid #fbcfe8; border-radius: 1rem; padding-left: .85rem; background: #fff; }
        .search-ico { color: #db2777; }
        .search-field input { margin: 0; border: 0; box-shadow: none; background: transparent; }
        .search-field button { padding: .55rem .95rem; margin-right: .3rem; color: #be185d; border: 0; border-radius: .75rem; background: #fdf2f8; font: 700 .78rem var(--font-body, 'Quicksand', sans-serif); cursor: pointer; }
        .search-field button:hover { background: #fce7f3; }
        .toolbar-note { color: var(--nenis-muted, #93627e); font-size: .78rem; font-weight: 700; }
        .box-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; }
        .box-card { display: block; padding: 1.25rem; color: inherit; text-decoration: none; transition: transform .2s ease, border-color .2s ease, box-shadow .2s ease; }
        .box-card:hover { transform: translateY(-3px); border-color: rgba(236, 72, 153, .45); box-shadow: 0 20px 40px -22px rgba(190, 24, 93, .28); }
        .box-card-top, .box-card-footer { display: flex; align-items: center; justify-content: space-between; gap: .6rem; }
        .box-code { color: #db2777; font-size: .74rem; font-weight: 800; letter-spacing: .1em; background: #fdf2f8; padding: .2rem .6rem; border-radius: 999px; border: 1px solid #fbcfe8; }
        .nfc-badge { padding: .25rem .6rem; border-radius: 999px; color: #93627e; background: #f8f1f6; font-size: .68rem; font-weight: 700; }
        .nfc-badge.bound { color: #be185d; background: #fce7f3; }
        .box-card h2 { margin-top: 1rem; color: var(--nenis-ink-strong, #831843); font-size: 1.1rem; font-weight: 800; }
        .box-location { display: inline-flex; align-items: center; gap: .35rem; margin-top: .3rem; color: var(--nenis-muted, #93627e); font-size: .8rem; font-weight: 600; }
        .box-card-footer { margin-top: 1.35rem; padding-top: .8rem; border-top: 1px solid #fce7f3; color: var(--nenis-muted, #93627e); font-size: .76rem; }
        .box-card-footer strong { color: var(--nenis-ink-strong, #831843); font-size: .95rem; }
        .arrow { color: #db2777; }
        .empty-state { padding: 3.5rem 1.5rem; text-align: center; display: grid; justify-items: center; gap: .6rem; }
        .empty-mark { margin-bottom: .35rem; }
        .empty-state h2 { color: var(--nenis-ink-strong, #831843); font-size: 1.2rem; font-weight: 800; }
        .empty-state p { max-width: 420px; margin-bottom: .6rem; color: var(--nenis-muted, #93627e); font-size: .86rem; }
        .skeleton { height: 185px; background: linear-gradient(110deg,#fff8fb 30%,#fce7f3 50%,#fff8fb 70%); background-size: 200% 100%; animation: inventory-shimmer 1.4s infinite; }
        .back-link { display: inline-flex; align-items: center; gap: .35rem; margin-bottom: .75rem; color: #be185d; font-size: .82rem; font-weight: 700; text-decoration: none; }
        .back-link:hover { text-decoration: underline; }
        .detail-header { align-items: center; }
        .header-actions { display: flex; gap: .6rem; }
        .detail-grid { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(280px, .7fr); gap: 1rem; }
        .items-card, .nfc-card, .activity-card { padding: 1.25rem; }
        .total-pill { padding: .32rem .75rem; color: #be185d; border-radius: 999px; background: #fdf2f8; border: 1px solid #fbcfe8; font-size: .74rem; font-weight: 800; }
        .add-item-row { display: grid; grid-template-columns: 1.2fr 1fr 78px auto; gap: .55rem; margin: 1.1rem 0; }
        .add-item-row input { margin: 0; }
        .add-item-row .primary-button { padding-inline: 1rem; border-radius: .9rem; }
        .items-list { border-top: 1px solid #fce7f3; }
        .item-row { display: flex; align-items: center; gap: .75rem; padding: .78rem 0; border-bottom: 1px solid #fdf2f8; }
        .item-mark { display: grid; place-items: center; width: 2.1rem; height: 2.1rem; color: #db2777; border-radius: .75rem; background: #fdf2f8; border: 1px solid #fbcfe8; }
        .item-info { flex: 1; min-width: 0; }
        .item-info strong, .item-info span { display: block; }
        .item-info strong { color: var(--nenis-ink-strong, #831843); font-size: .88rem; }
        .item-info span { overflow: hidden; color: var(--nenis-muted, #93627e); font-size: .74rem; text-overflow: ellipsis; white-space: nowrap; }
        .quantity-control { display: flex; align-items: center; gap: .55rem; }
        .quantity-control button { display: inline-flex; align-items: center; justify-content: center; width: 2rem; height: 2rem; color: #be185d; border: 1.5px solid #fbcfe8; border-radius: .65rem; background: #fff7fb; cursor: pointer; }
        .quantity-control button:hover:not(:disabled) { background: #fce7f3; }
        .quantity-control strong { min-width: 1.35rem; text-align: center; color: var(--nenis-ink-strong, #831843); font-size: .88rem; font-weight: 800; }
        .nfc-symbol { margin-bottom: .75rem; }
        .nfc-card p { margin: .55rem 0; color: var(--nenis-muted, #93627e); font-size: .8rem; line-height: 1.55; }
        .nfc-card code { display: block; overflow: hidden; padding: .65rem .75rem; color: #9d174d; border: 1px solid #fbcfe8; border-radius: .75rem; background: #fff5f9; font: 600 .7rem ui-monospace, SFMono-Regular, Consolas, monospace; text-overflow: ellipsis; white-space: nowrap; }
        .full { width: 100%; margin-top: .75rem; }
        .activity-card { margin-top: 1rem; }
        .movement { display: flex; gap: .75rem; padding: .75rem 0; border-bottom: 1px solid #fdf2f8; }
        .movement > span { color: #db2777; font-size: .84rem; font-weight: 800; min-width: 1.6rem; }
        .movement > span.negative { color: #be123c; }
        .movement strong, .movement small { display: block; }
        .movement strong { color: var(--nenis-ink-strong, #831843); font-size: .8rem; }
        .movement small { margin-top: .1rem; color: var(--nenis-muted, #93627e); font-size: .7rem; }
        .inline-empty, .detail-loading { padding: 2rem; color: var(--nenis-muted, #93627e); text-align: center; font-size: .84rem; font-weight: 600; }
        .detail-loading { padding: 3rem; }
        @keyframes inventory-shimmer { to { background-position: -200% 0; } }
        @media (max-width: 900px) { .box-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .detail-grid { grid-template-columns: minmax(0, 1fr); } .detail-aside { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; } .activity-card { margin-top: 0; } }
        @media (max-width: 640px) { .inventory-page { width: 100%; min-width: 0; } .page-header, .toolbar { align-items: stretch; flex-direction: column; } .page-header > .primary-button, .header-actions > button { width: 100%; } .stat-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .45rem; } .stat-card { min-height: 5.5rem; padding: .65rem .55rem; flex-direction: column; align-items: flex-start; justify-content: center; gap: .4rem; } .stat-card strong { font-size: 1.15rem; } .stat-card small { font-size: .64rem; line-height: 1.2; } .box-grid, .form-grid, .detail-aside { grid-template-columns: minmax(0, 1fr); } .header-actions { flex-wrap: wrap; } .add-item-row { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } .add-item-row .primary-button { grid-column: span 2; } .toolbar-note { align-self: flex-start; } .box-card-footer { flex-wrap: wrap; justify-content: flex-start; } .quantity-control { gap: .35rem; } .quantity-control button { width: 44px; min-height: 44px; } .panel-actions { flex-wrap: wrap; } .panel-actions > button { flex: 1 1 130px; } }
    `]
})
export class InventoryComponent implements OnInit {
    private readonly api = inject(ApiService);
    private readonly toast = inject(ToastService);
    private readonly route = inject(ActivatedRoute);

    readonly boxes = signal<InventoryBoxSummaryDto[]>([]);
    readonly selectedBox = signal<InventoryBoxDto | null>(null);
    readonly loading = signal(true);
    readonly saving = signal(false);
    readonly showCreate = signal(false);
    readonly boxId = signal<string | null>(null);
    readonly totalUnits = computed(() => this.boxes().reduce((sum, box) => sum + box.totalUnits, 0));
    readonly totalArticleTypes = computed(() => this.boxes().reduce((sum, box) => sum + box.articleTypesCount, 0));

    newBox = { code: '', name: '', location: '' };
    newItem = { name: '', variant: '', quantity: 1 };
    search = '';

    ngOnInit(): void {
        this.route.paramMap.subscribe(params => {
            const id = params.get('id');
            this.boxId.set(id);
            if (id) this.loadBox(id); else this.loadBoxes();
        });
    }

    loadBoxes(): void {
        this.loading.set(true);
        this.api.getInventoryBoxes(this.search).subscribe({
            next: boxes => { this.boxes.set(boxes); this.loading.set(false); },
            error: () => { this.loading.set(false); this.toast.error('No pudimos cargar el inventario.'); }
        });
    }

    loadBox(id: string): void {
        this.loading.set(true);
        this.api.getInventoryBox(id).subscribe({
            next: box => { this.selectedBox.set(box); this.loading.set(false); },
            error: () => { this.loading.set(false); this.toast.error('No pudimos cargar esta caja.'); }
        });
    }

    createBox(): void {
        if (!this.newBox.code.trim() || !this.newBox.name.trim()) {
            this.toast.warning('Escribe un código y un nombre para la caja.');
            return;
        }
        this.saving.set(true);
        this.api.createInventoryBox(this.newBox).subscribe({
            next: () => { this.saving.set(false); this.showCreate.set(false); this.newBox = { code: '', name: '', location: '' }; this.toast.success('Caja creada.'); this.loadBoxes(); },
            error: error => { this.saving.set(false); this.toast.error(error?.error?.message || 'No pudimos crear la caja.'); }
        });
    }

    addItem(): void {
        const box = this.selectedBox();
        if (!box || !this.newItem.name.trim() || this.newItem.quantity < 1) return;
        this.saving.set(true);
        this.api.addInventoryItem(box.id, this.newItem).subscribe({
            next: updated => { this.selectedBox.set(updated); this.newItem = { name: '', variant: '', quantity: 1 }; this.saving.set(false); this.toast.success('Existencia actualizada.'); },
            error: error => { this.saving.set(false); this.toast.error(error?.error?.message || 'No pudimos agregar el artículo.'); }
        });
    }

    adjustItem(item: InventoryItemDto, delta: number): void {
        this.api.adjustInventoryItem(item.id, delta).subscribe({
            next: updated => this.selectedBox.set(updated),
            error: error => this.toast.error(error?.error?.message || 'No pudimos actualizar la existencia.')
        });
    }

    readonly printTarget = signal<{ kind: LabelTemplateKind; id: string; title: string } | null>(null);

    requestBoxLabel(): void {
        const box = this.selectedBox();
        if (!box) return;
        this.printTarget.set({ kind: 'InventoryBox', id: box.id, title: `Caja ${box.code} · ${box.name}` });
    }

    requestItemLabel(item: InventoryItemDto): void {
        this.printTarget.set({ kind: 'InventoryItem', id: item.id, title: `${item.name}${item.variant ? ' · ' + item.variant : ''}` });
    }

    async copyNfcLink(): Promise<void> {
        const url = this.selectedBox()?.nfcUrl;
        if (!url) return;
        try { await navigator.clipboard.writeText(url); this.toast.success('Enlace NFC copiado.'); }
        catch { this.toast.info(url); }
    }
}
