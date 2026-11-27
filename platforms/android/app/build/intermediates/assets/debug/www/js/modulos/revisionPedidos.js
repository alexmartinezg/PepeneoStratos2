angular.module('revision.controllers', [])

.controller('revisionPedidosCtrl', function ($scope, $state) {

    var ventas = JSON.parse(localStorage.getItem("ventas_originales") || "[]");
    var ids = JSON.parse(localStorage.getItem("clientes_revision_ids") || "[]");

    var filtradas = ventas.filter(function (venta) {
        return ids.includes(venta.id_cliente);
    });

    var agrupadas = {};
    var codigosVenta = [];

    filtradas.forEach(function (venta) {

        codigosVenta.push(venta.cod_venta);

        if (!agrupadas[venta.id_cliente]) {
            agrupadas[venta.id_cliente] = {
                nombre_cliente: venta.nombre,
                pedidos: [],
                totalCliente: 0
            };
        }

        agrupadas[venta.id_cliente].pedidos.push(venta);
        agrupadas[venta.id_cliente].totalCliente += parseFloat(venta.total);

        agrupadas[venta.id_cliente].totalCliente =
            parseFloat(agrupadas[venta.id_cliente].totalCliente.toFixed(2));

    });

    $scope.clientes = Object.values(agrupadas);

    $scope.totalGeneral = 0;

    $scope.clientes.forEach(function (c) {
        $scope.totalGeneral += c.totalCliente;
    });

    $scope.totalGeneral = parseFloat($scope.totalGeneral.toFixed(2));

    // 🔥 IR A DETALLE GENERAL
 $scope.irADetalleGeneral = function () {
     localStorage.setItem(
         "ventas_seleccionadas",
         JSON.stringify(codigosVenta)
     );
     // 🔥 NUEVO: guardar mapa de clientes
     var clientesMapa = {};
     $scope.clientes.forEach(function (c) {
         c.pedidos.forEach(function (p) {
             clientesMapa[p.cod_venta] = c.nombre_cliente;
         });
     });
     localStorage.setItem(
         "mapa_clientes",
         JSON.stringify(clientesMapa)
     );
     $state.go('app.detalleGeneral');

 };

});