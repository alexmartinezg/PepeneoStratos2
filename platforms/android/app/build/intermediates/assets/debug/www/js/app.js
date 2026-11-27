// Ionic Starter App

angular.module('starter', ['ionic',
    'starter.controllers',
    'login.controllers',
    'home.controllers',
    'inventario.controllers',
    'ordenes.controllers',
    'detalle.controllers',
    'inventario_resumen.controllers',
    'consolidado.controllers',
    'revision.controllers',
    'detalleGeneral.controllers',
    'detalle.services',
    'ionic-material',
    'ionMdInput',
    'ngCordova'
])

.run(function($ionicPlatform) {
    $ionicPlatform.ready(function() {
        if (window.cordova && window.cordova.plugins.Keyboard) {
            cordova.plugins.Keyboard.hideKeyboardAccessoryBar(true);
        }
        if (window.StatusBar) {
            StatusBar.styleDefault();
        }
    });
})

.config(function($stateProvider, $urlRouterProvider, $ionicConfigProvider) {

    $ionicConfigProvider.views.maxCache(0);

    $stateProvider
    .state('app', {
        url: '/app',
        abstract: true,
        templateUrl: 'templates/menu.html',
        controller: 'AppCtrl'
    })

    .state('app.home', {
        url: '/home',
        views: {
            'menuContent': {
                templateUrl: 'templates/home.html',
                controller: 'homeCtrl'
            }
        }
    })

    .state('app.history', {
        url: '/history',
        views: {
            'menuContent': {
                templateUrl: 'templates/history.html',
                controller: 'historyCtrl'
            }
        }
    })

    .state('app.detalle', {
        url: '/detalle',
        cache: false,
        views: {
            'menuContent': {
                templateUrl: 'templates/detalle.html',
                controller: 'detalleCtrl'
            },
        }
    })

    .state('app.login', {
        url: '/login',
        views: {
            'menuContent': {
                templateUrl: 'templates/login.html',
                controller: 'LoginCtrl'
            }
        }
    })

    .state('app.ordenes', {
        url: '/ordenes',
        views: {
            'menuContent': {
                templateUrl: 'templates/ordenes.html',
                controller: 'ordenesCtrl'
            }
        }
    })

    .state('app.inventario_resumen', {
        url: '/inventario_resumen',
        views: {
            'menuContent': {
                templateUrl: 'templates/inventario_resumen.html',
                controller: 'inventarioResumenCtrl'
            }
        }
    })

    .state('app.inventario', {
        url: '/inventario',
        views: {
            'menuContent': {
                templateUrl: 'templates/inventario.html',
                controller: 'inventarioCtrl'
            }
        }
    })

    .state('app.pendiente', {
        url: '/pendiente',
        views: {
            'menuContent': {
                templateUrl: 'templates/pendiente.html',
                controller: 'pendienteCtrl'
            }
        }
    })

   .state('app.revisionPedidos', {
       url: '/revision-pedidos',
       views: {
           'menuContent': {
               templateUrl: 'templates/revisionPedidos.html',
               controller: 'revisionPedidosCtrl'
           }
       }
   })

   .state('app.detalleGeneral', {
       url: '/detalle-general',
       views: {
           'menuContent': {
               templateUrl: 'templates/detalleGeneral.html',
               controller: 'detalleGeneralCtrl'
           }
       }
   })

    .state('app.consolidado', {
        url: '/consolidado',
        views: {
            'menuContent': {
                templateUrl: 'templates/consolidado.html',
                controller: 'consolidadoCtrl'
            }
        }
    })

    .state('app.invMuerto', {
            url: '/invMuerto',
            views: {
                'menuContent': {
                    templateUrl: 'templates/invMuerto.html',
                    controller: 'InventarioMuertoCtrl'
                }
            }
        })

    .state('app.detalleInvMuerto', {
      url: '/detalleInvMuerto/:idCompra',
      views: {
        'menuContent': { // o el nombre del ion-nav-view que uses en tu menú (ej. mainContent)
          templateUrl: 'templates/detalleInvMuerto.html',
          controller: 'detalleInvMuertoCtrl'
        }
      }
    });

    $urlRouterProvider.otherwise('/app/login');
});