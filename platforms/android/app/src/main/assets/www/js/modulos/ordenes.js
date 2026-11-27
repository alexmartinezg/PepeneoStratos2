angular.module('ordenes.controllers', ['ngCordova'])
 .controller('ordenesCtrl', function ($scope, $state, $stateParams, $timeout, $http, $ionicLoading, ionicMaterialMotion, ionicMaterialInk, pepeneoService, API_CONFIG) {

     $scope.ventas = [];
     $scope.moneda = localStorage.getItem('moneda');
     $(document).unbind('keypress');

     $scope.reset = function () {
         ExcQuery('UPDATE detalle SET scan = 0', function () { }, function () { });
     };

     $scope.$parent.showHeader();
     $scope.$parent.clearFabs();
     $scope.isExpanded = false;
     $scope.$parent.setExpanded(false);
     $scope.$parent.setHeaderFab(false);

     $scope.getVentas = function () {
         $scope.searchWord = '';

         var sucursal = API_CONFIG.sucursal_global;
         var esGA = localStorage.getItem('is_admin') || 0;

         var path = API_CONFIG.url + '/Pepeneo/listarFacturas?sucursal=' + sucursal + '&esGA=' + esGA;

         if (localStorage.getItem("desarrollo") == 1) {
             path = getServerPath() + 'motorista/productos_pepeneo?tipo=3';
         }

         $ionicLoading.show();

         pepeneoService.asegurarToken().then(function(token) {

             $http.post(path, {}).then(function (response) {

                 $ionicLoading.hide();
                 var data = response.data;

                 if (typeof (data) == 'string') {
                     $scope.ventas = [];
                     var mensaje = data.split(":");
                     alert(mensaje[0]);
                     $state.go('app.home');
                     return;
                 }

                 var enviadas = JSON.parse(localStorage.getItem('ordenes_enviadas') || "[]");

              $scope.ventas = data.filter(function (venta) {
                              return !enviadas.includes(String(venta.cod_venta));
                          }).map(function (venta) {
                              // Capturamos el texto largo venga de donde venga
                              var textoOriginal = (venta.comentario || venta.categoria || "").toString();

                              // Quitamos tildes/acentos y convertimos a minúsculas
                              var textoMinusculas = textoOriginal.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

                              var nuevaCategoria = "sin impuesto";

                              if (textoMinusculas.includes("isv") || textoMinusculas.includes("impuesto")) {
                                  nuevaCategoria = "Impuesto";
                              } else if (textoMinusculas.includes("refrigerado") || textoMinusculas.includes("refrigeracion")) {
                                  nuevaCategoria = "cadena de frio";
                              } else if (textoMinusculas.includes("dermatologico") || textoMinusculas.includes("cosmeticos")) {
                                  nuevaCategoria = "dermatologico / Cosmeticos / Higiene";
                              } else if (textoMinusculas.includes("ahorro punto") || textoMinusculas.includes("ahorropuntos")) {
                                  nuevaCategoria = "Ahorropuntos";
                              } else if (textoMinusculas.includes("leche")) {
                                  nuevaCategoria = "leche / alimentos /formulas";
                              }

                              // AQUÍ SE AGREGA EL LOG PARA VER AMBOS VALORES
                              console.log("Texto original:", textoOriginal, "| Nueva categoría:", nuevaCategoria);

                              // Guardamos el original para el insert de SQLite
                              venta.comentario_original = textoOriginal;

                              // Aplastamos las propiedades que lee el HTML para forzar la vista corta
                              venta.comentario = nuevaCategoria;
                              venta.categoria = nuevaCategoria;

                              return venta;
                          });

                 connexionDatabase();
                 db.transaction(function (tx) {
                     tx.executeSql("DELETE FROM ordenes", [], function () {
                         if ($scope.ventas.length === 0) {
                             console.log("No hay órdenes después del filtro");
                             return;
                         }

                         function procesarVenta(venta) {
                             // Rescatamos el comentario_original para no meter la data cortada a la BD
                             var comentarioSQL = (venta.comentario_original || "").replace(/'/g, "''");

                             return "('"
                                 + String(venta.cod_venta) + "','"
                                 + venta.id_cliente + "','"
                                 + (venta.nombre || "") + "','"
                                 + (venta.nombre_cliente || "") + "','"
                                 + (venta.cant_contada || 0) + "','"
                                 + venta.fecha + "','"
                                 + venta.total + "','"
                                 + comentarioSQL + "','"
                                 + venta.categoria + "')";
                         }

                         var query = "INSERT INTO ordenes (cod_venta,id_cliente,nombre,nombre_cliente,cant_contada,fecha,total,comentario,categoria) VALUES "
                                     + procesarVenta($scope.ventas[0]);

                         for (var i = 1; i < $scope.ventas.length; i++) {
                             query += "," + procesarVenta($scope.ventas[i]);
                         }

                         ExcQuery(query, function () {
                             console.log('Ordenes actualizadas en BD local');
                         }, function (err) {
                             console.log("Error SQL:", err);
                         });
                     });
                 });

             }).catch(function (error) {
                 $ionicLoading.hide();
                 $scope.ventas = [];
                 console.error("Error en HTTP POST:", error);
                 alert("Error al obtener los pedidos");
             });

         }).catch(function(error) {
             $ionicLoading.hide();
             console.error("Error asegurando token:", error);
             alert("Error de sesión: No se pudo validar tu acceso.");
         });
     };

    $scope.gotoDetalle = function (id) {
             localStorage.setItem('cod_venta', String(id));

             // Inyectamos la sucursal para que iniciarPepeneo no se bloquee
             localStorage.setItem('sucursal', String(API_CONFIG.sucursal_global));

             $state.go('app.detalle');
         };

     $scope.$on('$ionicView.enter', function () {
         $scope.getVentas();
         $scope.$broadcast('scroll.refreshComplete');
     });

 });