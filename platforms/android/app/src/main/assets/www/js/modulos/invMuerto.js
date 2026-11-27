angular.module('starter.controllers')
.controller('InventarioMuertoCtrl', function($scope, $state, pepeneoService) {
    $scope.moneda = "L";
    $scope.searchWord = '';
    $scope.pedidos = [];

    $scope.cargarPedidos = function() {
        pepeneoService.obtenerCompras().then(function(data) {

            // AQUÍ IMPRIMES LA RESPUESTA EN CONSOLA
            console.log("Datos del endpoint /pepeneoCompras/compras:", data);

            $scope.$applyAsync(function() {
                $scope.pedidos = data.dataTable || [];
            });
        }).catch(function(error) {
            console.error("Error al cargar el inventario muerto:", error);
        }).finally(function() {
            $scope.$broadcast('scroll.refreshComplete');
        });
    };

    $scope.cargarPedidos();

    $scope.doRefresh = function() {
        $scope.cargarPedidos();
    };

    $scope.gotoDetalle = function(idPedido) {
        localStorage.setItem("cod_compra_muerto", idPedido);
        $state.go('app.detalleInvMuerto', { idCompra: idPedido });
    };
});